# AirangGo can be read in English, chosen by a cookie

**Status:** accepted · 2027-01-02

AirangGo was Korean only: `NEXT_PUBLIC_LOCALE=ko` locked the build, and its header offered no
language. Visitors who do not read Korean used the browser's translation, which reads badly. We
already have every string in English, so AirangGo's header and its phone settings sheet now offer
Korean and English.

It still opens in Korean for everyone, whatever language the browser asks for. That includes SHOPRO's
members. English is shown only to a visitor who picked it, and a cookie (`site_language`, one year)
remembers the pick across pages, sign-in, checkout and later visits.

## Why a cookie here and a prefix on CheapestGo

CheapestGo puts the language in the address (`/ko/...`). On AirangGo that would add an `/en` copy of
every page, competing in search with CheapestGo's English pages, and every link that comes back to
AirangGo from SHOPRO, a payment or an email would have to carry the right prefix. With a cookie each
page keeps its one address. A crawler holds no cookie, so a search engine still sees a Korean site.

The price: a link shared from AirangGo opens in the reader's own choice, not the sender's.

## Consequences

- AirangGo's pages are rendered per request, as CheapestGo's are, because the same address has two
  languages. Do not add a cache in front of them that ignores the cookie.
- next-intl's own `NEXT_LOCALE` cookie is not used there. Its middleware wrote `en` into it for
  Korean browsers while the site was Korean only.
