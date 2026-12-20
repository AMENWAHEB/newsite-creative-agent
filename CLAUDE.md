# NEWSITE Creative Agent

Telegram bot (`agent.py`, deployed as a Procfile worker) that makes marketing content for NEWSITE: website subscriptions at 299₪/month for Israeli small businesses, in Hebrew and Arabic. The person working here is non-technical and writes in Hebrew: answer in Hebrew, plainly.

## Context to read first
- **Shared brain:** the person's knowledge base (standing rules, project map, who does what, editing know-how) lives on his Mac in `~/.claude/brain/`, not in this public repo. A cloud session can't see the Mac: for video/DaVinci editing or his files, call `list_computer_folders` then `request_computer_folder` for the `עריכת-וידאו` folder, read `~/.claude/brain/README.md` there with `_host`, and follow it. Never promise DaVinci edits from the cloud without that attach. Don't make him re-explain what's written there.
- `.agents/product-marketing.md`: NEWSITE positioning, audience, voice. Every marketing skill reads it. Lines marked **חסר** are unknown: ask, never invent prices, results or testimonials.
- `docs/playbook.md`: what tools we have and when to use them. Update its changelog when adding a tool.

## Which skill for which job
| Job | Skill |
|---|---|
| Ad copy, hooks, variations for Meta | `ad-creative` (campaign strategy: `ads`) |
| Landing or page copy | `copywriting`, then `humanizer` on the result |
| Edit existing copy | `copy-editing` |
| Organic posts, carousels, reels scripts | `social` |
| Content plan / calendar | `content-strategy` |
| Offer, pricing, why it doesn't sell | `offers`, `pricing`, `marketing-psychology` |
| Page not converting | `cro` |
| Trends / what's hot now | `last30days` (keyless sources first; ask before reading browser cookies) |
| Competitors | `competitor-profiling` |
| SEO | `seo-audit`, `ai-seo`, `schema`, or `seo:seo` for Hebrew/Israeli SEO |
| Marketing images | `image`; generation via the myallin tools |
| Video from code (MP4) | `hyperframes` and its sibling skills |
| Directing a full video (storyboard, timing, sound design, QA) | `motion-video-director` when installed at user level (`~/.claude/skills/`); render with `hyperframes` or its own renderer. Personal licence: never copy its files into this public repo |
| Building or redesigning a web page | `taste-skill` or `frontend-design`, with `ui-ux-pro-max` for palettes/fonts; review with `impeccable`, `apple-design` |
| Diagrams, flowcharts, timelines | `diagram-design` |
| Code changes to the bot | `karpathy-guidelines`; bugs: `systematic-debugging`; before saying "done": `verification-before-completion` |
| Larger code features | `writing-plans`, then `executing-plans` |

## Rules that override skill descriptions
- `brainstorming` and `using-superpowers` describe themselves as mandatory for everything. They are not here: use `brainstorming` only for a genuinely new feature or campaign, not for small edits or questions.
- Hebrew/Arabic copy keeps RTL and the brand colors (#6B46C1, white, blue-purple gradient).
- Never publish ads, change budgets, or post to social accounts without the person's explicit yes.

## Repo layout
- `.claude/skills/`: installed skills (third-party, MIT/Apache; licenses in `.claude/skills/_licenses/`). Installed without their hooks.
- `mods/newsite-studio/`: our Claude Code mod (work board, cheap-model headline sorting). Test: `claude plugin test mods/newsite-studio`.
