import { NextRequest, NextResponse } from "next/server";

const CRAWLER_UA_REGEX =
  /WhatsApp|facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|Pinterest|SkypeUriPreview|vkShare|Applebot/i;

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/card/")) {
    const ua = request.headers.get("user-agent") || "";
    if (CRAWLER_UA_REGEX.test(ua)) {
      const slug = pathname.slice("/card/".length).replace(/\/+$/, "");
      if (slug && !slug.includes("/")) {
        const metaUrl = new URL(`/api/meta/${slug}${search}`, request.url);
        return NextResponse.rewrite(metaUrl);
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/card/:slug*"],
};

