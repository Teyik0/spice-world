import { env } from "@spice-world/server/lib/env";
import { shopperIp } from "@spice-world/server/lib/shopper-ip";
import {
  betterAuthPlugin,
  delegatedUsers,
} from "@spice-world/server/plugins/auth.plugin";
import { drizzleErrorPlugin } from "@spice-world/server/plugins/drizzle.plugin";
import { Elysia } from "elysia";

import * as LocaleModel from "../locales/model";
import { mcpPlugin } from "../mcp/tools";
import * as OrderModel from "../orders/model";
import * as CartModel from "./model";
import { cartService } from "./service";

export const cartRouter = new Elysia({
  normalize: false,
  name: "cart",
  prefix: "/account/cart",
  tags: ["Cart"],
})
  .use(drizzleErrorPlugin)
  .use(betterAuthPlugin)
  .use(mcpPlugin)
  .get(
    "/",
    {
      access: "login",
      query: LocaleModel.localeQuery,
      response: { 200: CartModel.cart },
      mcp: {
        name: "get_cart",
        audience: ["shop"],
        description:
          "Return the user's cart priced now: lines with their issue (UNAVAILABLE, INSUFFICIENT_STOCK), the discount code and why it does not apply, totals in euro cents, and blockedBy, the reason checkout would refuse (null when ready).",
      },
    },
    async ({ query, set, user }) => {
      set.headers["cache-control"] = "private, no-store";
      return await cartService.get({ ...query, userId: user.id });
    },
  )
  .patch(
    "/",
    {
      access: "login",
      body: CartModel.patchBody,
      query: LocaleModel.localeQuery,
      response: { 200: CartModel.cart },
      mcp: {
        name: "update_cart",
        audience: ["shop"],
        description:
          "Change the user's cart in one call. items.set gives the total quantity wanted for each variant (not an increment) and adds missing lines; items.remove drops variants; discountCode applies a code the user gave you, null removes it. All or nothing: a variant not for sale or short of stock refuses the whole call, and the error names it. Unknown, used up or already used codes are refused; a code that does not fit the lines yet is kept with its problem. Code attempts are rate limited: never guess codes.",
      },
    },
    async ({ body, query, user, request, server }) =>
      await cartService.patch({
        ...body,
        ...query,
        userId: user.id,
        addedBy: delegatedUsers.get(request)?.agent.id ?? null,
        ip: shopperIp(
          request,
          server,
          env.PROXY_SECRET,
          env.BEHIND_EDGE === "1",
        ),
      }),
  )
  .post(
    "/merge",
    {
      access: "login",
      body: CartModel.mergeBody,
      query: LocaleModel.localeQuery,
      response: { 200: CartModel.mergeResult },
    },
    async ({ body, query, user }) =>
      await cartService.merge({ ...body, ...query, userId: user.id }),
  )
  .post(
    "/checkout",
    {
      access: "login",
      body: CartModel.checkoutBody,
      response: { 201: OrderModel.checkoutResult },
    },
    async ({ body, user, request, server }) =>
      await cartService.checkout({
        ...body,
        userId: user.id,
        ip: shopperIp(
          request,
          server,
          env.PROXY_SECRET,
          env.BEHIND_EDGE === "1",
        ),
      }),
  );
