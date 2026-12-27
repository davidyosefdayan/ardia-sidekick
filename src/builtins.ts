// The skills that come with Sidekick, written for the tools it has (TOOLS in src/claude.ts, RULES in src/suite.ts).
// The words of a site's skill bring it up when they come up in a question. Those of the others only help to find them after a /.
export const BUILTINS: { name: string; raw: string }[] = [
  {
    name: "summarize",
    raw: `---
name: summarize
description: Distill a long page, article, doc, or discussion thread into crisp takeaways without fluff.
autoInject:
  keywords: ["tldr", "summary", "key takeaways"]
---
# Summarize

Turn a long page, highlighted passage, or discussion into a fast, accurate brief built for a narrow side panel.

## Workflow
0. On a YouTube video, summarize what \`read_transcript\` gives you and skip step 1: the page's text is mostly other videos.
1. Check whether \`<page>\` was cut short (\`first N of M characters\`) or is a dynamic feed/thread. If key parts are missing, pull the rest with \`ardia read --scroll\` or \`ardia scroll\` before summarizing.
2. Separate primary facts from opinion or speculation. Keep exact numbers, dates, names, versions, and prices from the source.
3. Match the length to the source: a short post needs 3 lines; a deep technical article or long thread needs structured sections.

## Format
- **Verdict (1–2 lines):** The core point or conclusion upfront.
- **Key points (3–5 bullets):** Concrete facts, claims, or decisions—no generic filler.
- **Notable caveats or pushback (only if present):** Trade-offs, dissent in comments, or unanswered questions.

## Rules
- Never invent conclusions the page didn't make.
- If the page is a forum or comment thread, distinguish the author's claim from what commenters actually agreed or pushed back on.`,
  },
  {
    name: "compare",
    raw: `---
name: compare
description: Compare options across open @tabs, background tabs, or items on a page with a tight table and verdict.
autoInject:
  keywords: ["versus", "vs", "pros and cons"]
---
# Compare

Compare multiple products, plans, hotels, libraries, or pages side by side without dropping details.

## Workflow
1. Gather every option completely first:
   - If the user added \`@tabs\`, read all of them.
   - If options are links on the current page or need lookup across sites, open them in parallel with \`open_tabs\` (up to 8) and read each with \`read_page\` or \`ardia\` (\`tabs: [...]\`).
   - If specs or pricing sit lower down or behind a tab/toggle, scroll or read further so every option is evaluated on the same criteria.
2. Normalize units, currencies, billing periods (monthly vs annual), and hidden fees so rows are apples-to-apples.
3. Mark any missing detail as \`Not listed\` instead of guessing.

## Format
- Start with a **1-line bottom line** naming the best pick (or conditional split: "Pick A for X, B for Y").
- Follow with a compact Markdown table (**at most 3 columns** for a narrow panel; if comparing 3+ options, put criteria in rows or use compact bullet cards per option).
- End with **Watch out for** (2–3 concrete trade-offs or hidden limits found in the fine print).`,
  },
  {
    name: "extract",
    raw: `---
name: extract
description: Extract structured lists, tables, prices, links, or specs from a page into clean Markdown, CSV, or JSON.
autoInject:
  keywords: ["scrape", "csv", "json", "table", "list"]
---
# Extract

Pull clean, complete structured data from cards, search results, tables, or long scrolling feeds.

## Workflow
1. Pick the most direct Ardia command for the structure on the page:
   - Repeated cards or rows: \`ardia query <row-selector> --fields name=<sel>,price=<sel>,url=<sel>@href --limit <n>\`
   - Links matching a pattern: \`ardia links <substring> --limit <n>\`
   - Long or lazy-loaded feeds: \`ardia read --scroll -s <list-selector> --limit <rows>\`
   - Form fields and current labels: \`ardia form\`
2. Check for pagination or "Load more" if the user asked for all items. State clearly if a list was truncated or capped by the site.
3. Keep values verbatim as shown on the page (preserve currency symbols, units, dates, and exact URLs). Leave absent fields blank or \`null\`—never fabricate.

## Output
- Use the format the user asked for (CSV code block, JSON code block, or clean Markdown table).
- If they didn't specify a format and there are ≤3 short columns, use a Markdown table; for 4+ fields, use a clean CSV or JSON code block so it copies cleanly without wrapping in the side panel.
- State the exact count extracted (e.g. \`18 items extracted\`).`,
  },
  {
    name: "draft-reply",
    raw: `---
name: draft-reply
description: Draft an email, message, comment, or reply that matches the user's voice and checks details before sending.
autoInject:
  keywords: ["write", "email", "message", "respond"]
---
# Draft Reply

Write natural, human replies for email, chat, social posts, PR comments, or support tickets.

## Match the user's voice
1. Read the visible thread first—especially any earlier messages written by the user—to match their language, casing, formality, length, greeting, and sign-off.
2. Keep it brief and direct. Avoid stiff AI filler ("I hope this email finds you well", "Thank you for reaching out", "Please don't hesitate to let me know", excessive bullet lists for a casual note).
3. Reply directly to every concrete question or scheduling detail in the incoming message; don't leave placeholders unless the user genuinely has to supply a missing fact.

## Before typing or sending
- If the user asked to **draft** or **write** a reply (without explicitly saying to send it), show the ready-to-copy draft in your response and stop—don't send it.
- If the user asked to **type** it into a compose box or **send** it:
  1. Verify the recipient, subject/channel, and whether it's Reply vs Reply All.
  2. Before clicking Send/Post, state in one line who receives it and the subject/summary, then call the tool (the user's Allow card confirms the final click).
  3. Never invent an email address or commit the user to money, deadlines, or meetings they didn't mention.`,
  },
  {
    name: "fact-check",
    raw: `---
name: fact-check
description: Verify claims on the page or in highlighted text against primary sources using web search.
autoInject:
  keywords: ["verify", "debunk", "claims"]
---
# Fact Check

Verify concrete factual claims from \`<highlighted>\` or \`<page>\` using independent, primary sources.

## Workflow
1. Pull out the specific, testable claims (numbers, dates, quotes, causal assertions, attributions). Skip pure opinion unless it rests on a stated fact.
2. Use \`WebSearch\` to look for **primary sources** first (official docs, filings, datasets, peer-reviewed papers, original transcripts/announcements) rather than secondary rewrites of the same article.
3. Cross-check dates carefully—a claim that was true two years ago may be outdated today.

## Format
For each claim:
- **Claim:** Short verbatim or paraphrased statement.
- **Verdict:** \`Supported\`, \`Partially true\`, \`Misleading / Missing context\`, \`Disputed\`, or \`Unverified\`.
- **Evidence:** 1–2 crisp lines with exact figures/dates and the source name + link.

## Rules
- Never judge a claim from memory alone when it involves recent stats, policy, pricing, or quotes.
- If no authoritative source confirms or refutes a claim, label it \`Unverified\` and say what would settle it.`,
  },
  {
    name: "deep-research",
    raw: `---
name: deep-research
description: Run multi-source research by searching broadly, opening primary sources in background tabs, and synthesizing findings.
autoInject:
  keywords: ["investigate", "sources"]
---
# Deep Research

Gather grounded answers across multiple sites instead of stopping at search snippets.

## Workflow
1. Clarify the core sub-questions silently and run focused \`WebSearch\` queries covering different angles (official docs, independent benchmarks/reviews, recent updates, and criticisms).
2. Open the strongest 3–6 primary sources in parallel background tabs with \`open_tabs\`.
3. Read each opened tab with \`read_page\` (or \`ardia\` with \`tabs: [...]\` to scroll/query multiple tabs in one call). Never cite a page you only saw as a search snippet if the detail matters.
4. Cross-check discrepancies: when two sources disagree, note the dates and methodology behind each.
5. Close tabs you opened only if the user asked to keep things tidy; otherwise leave key sources open beside the chat so the user can inspect them.

## Format
- **Bottom line:** Direct answer in 2–3 lines.
- **Findings:** Grouped by theme with exact figures, dates, and inline source links.
- **Disagreements & gaps:** Anything conflicting, outdated, or unverified.`,
  },
  {
    name: "github",
    raw: `---
name: github
siteSpecific: true
description: GitHub navigation, PR review, issue triage, and scoped reading guidance.
autoInject:
  keywords: ["github", "pull request"]
  url:
    - github.com
    - gist.github.com
---
# GitHub

## Direct URLs
Jump straight to the page you need instead of clicking through feeds:
- Repo: \`https://github.com/{owner}/{repo}\`
- Issues / PRs: \`https://github.com/{owner}/{repo}/issues\` or \`/pulls\`
- Specific item: \`https://github.com/{owner}/{repo}/issues/{n}\` or \`/pull/{n}\`
- PR diff: \`https://github.com/{owner}/{repo}/pull/{n}/files\`
- Search: \`https://github.com/search?q={query}&type=issues|pullrequests|repositories|code\`

## Reading & reviewing efficiently
- GitHub pages carry heavy navigation chrome. When reading or querying, scope to \`main\` (e.g. \`ardia text main\`).
- For code reviews, open the \`Files changed\` tab (\`/pull/{n}/files\`) and check collapsed large diffs or hidden conversation threads before concluding nothing changed.
- On long issue or PR timelines, use \`ardia read --scroll\` if intermediate comments are collapsed under "Load more".
- Always note the exact branch, commit SHA, or file path + line numbers when citing code.
- Before posting a comment, review, merge, or label change, confirm the signed-in account and state the exact action in one line.`,
  },
  {
    name: "google",
    raw: `---
name: google
siteSpecific: true
description: Google Docs, Sheets, Drive, and Calendar, including how to read a document or sheet in full.
autoInject:
  keywords: ["google doc", "google docs", "google sheet", "google sheets", "google drive", "google calendar"]
  url:
    - docs.google.com
    - drive.google.com
    - calendar.google.com
---
# Google

## The right account
- With several Google accounts, \`/u/{n}/\` in the address says which one is in use. Keep that number when you open another Google page.
- "You need access" often only means the wrong account is in front. Say so; never press Request access unless asked.

## Reading a document
Google draws the text of a document as a picture, so \`read_page\` on it often gets only menus.
1. Take the id from the address: \`docs.google.com/document/d/{id}/edit\`.
2. Open \`https://docs.google.com/document/d/{id}/mobilebasic\` with \`open_tabs\` and read that tab with \`read_page\`: the whole text as a plain page.
3. If it won't open, use \`look\` and scroll through the document.

## Reading a sheet
1. Open \`https://docs.google.com/spreadsheets/d/{id}/htmlview\` the same way: every tab of the sheet as plain tables.
2. Give cells as column and row (\`B7\`) and name the tab. Say so when you only read a part.

## Changing a document or sheet
- What you type goes where the cursor is, and saves at once. For anything longer than a line, give the text ready to copy instead.
- Never change sharing, move, or delete a file unless the user asked for exactly that.

## Calendar
- Check the time zone and which calendar an event is on before you say when something is.
- To add an event, open \`https://calendar.google.com/calendar/render?action=TEMPLATE&text={title}&dates={start}/{end}&details={notes}&location={place}\`, times as \`YYYYMMDDTHHMMSS\`. It opens filled in, and nothing is saved until Save. Guests get an email, so name them before you save.`,
  },
  {
    name: "gmail",
    raw: `---
name: gmail
siteSpecific: true
description: Gmail search operators, multi-account /u/N/ checks, thread reading, and safe reply guidance.
autoInject:
  keywords: ["gmail"]
  url:
    - mail.google.com
---
# Gmail

## Account & navigation awareness
- Check the \`/mail/u/{n}/\` segment in the URL (and account badge) if the user uses multiple Google accounts—never assume \`/u/0/\` is the right inbox.
- Use Gmail search operators in the search box for fast lookup: \`from:\`, \`to:\`, \`subject:\`, \`has:attachment\`, \`filename:\`, \`in:inbox\`, \`in:sent\`, \`is:unread\`, \`after:YYYY/MM/DD\`, \`before:YYYY/MM/DD\`.

## Reading threads
- Collapsed messages in a long thread hide earlier replies; check whether a thread has collapsed items before stating what was or wasn't said.
- Distinguish clearly between the sender, other recipients on CC, and quoted prior messages.

## Composing & sending safely
- Prefer replying in the existing thread over starting a new email unless the user asked for a fresh thread.
- Check **Reply vs Reply All** explicitly on multi-person threads.
- Before clicking Send, verify the \`To\` / \`Cc\` recipients, subject line, and non-empty body, and summarize them in one line for the user's Allow confirmation.`,
  },
  {
    name: "youtube",
    raw: `---
name: youtube
siteSpecific: true
description: Read what is said in a YouTube video from its transcript, and what to do when it has none.
autoInject:
  keywords: ["youtube", "video transcript"]
  url:
    - youtube.com
    - www.youtube.com
    - m.youtube.com
    - youtu.be
---
# YouTube

## What is said in a video
- Call \`read_transcript\` first, also to summarize a video or explain a song. It takes one step and no clicks.
- Don't judge by the page: its text is mostly the titles of other videos, and the subtitles button can say "unavailable" when there is a transcript.
- The transcript is enough for a summary. Don't scroll, search the web, read the comments or open other pages as well, unless the user asks for more than the video.
- It is often made by a machine, so names and sung or rapped words can be wrong. Go by the title and description for names, and say it only where it matters.
- What someone says or raps in a video is their side of it. Say it as theirs, not as a fact.
- For a song, say what it is about in your own words, with a line or two at most from the lyrics.
- If it was cut short, call it again with \`from\` until you have the part you need, or all of it for a summary.

## When there is no transcript
- Say so in one line, answer from the title, the description and one \`see_page\`, and offer to look at the comments. Then stop.

## Comments and times
- When the user asks about comments, get them with \`ardia query ytd-comment-thread-renderer --fields "author=#author-text,text=#content-text" --limit 30\`. They load late: if there are none, \`ardia scroll down\` once and try again before you say there are none.
- Cite timestamps as \`MM:SS\` (or \`H:MM:SS\`) when answering questions about specific moments in a video.`,
  },
  {
    name: "amazon",
    raw: `---
name: amazon
siteSpecific: true
description: Amazon product research, anti-bot navigation hygiene, scoped selectors, and order/cart guidance.
autoInject:
  keywords: ["amazon"]
  url:
    - "amazon.*"
    - "www.amazon.*"
---
# Amazon

## Navigate like a person
- Amazon aggressively flags fabricated deep links and edited query URLs. When searching from scratch, open the homepage and use the header search box, filters, and sort dropdown instead of hand-crafting search URLs.
- If a page shows a robot check, CAPTCHA, or "Access Denied", stop and tell the user—never try to bypass it.

## Read only the part you need
Amazon pages are huge. Scope reads when possible:
- Search results: \`ardia query '[data-component-type="s-search-results"] [data-component-type="s-search-result"]'\`
- Product details: \`#dp\` or \`#centerCol\`
- Cart: \`#activeCartViewForm\`

## Product & order checks
- Check **price, coupon/subscribe-and-save toggle, shipping cost, delivery date, seller ("Ships from / Sold by"), and selected variant (size/color)** before reporting a price.
- Verify the active account and delivery address in the header before checkout or order questions.
- Never place an order or enter payment details without explicit confirmation.`,
  },
];
