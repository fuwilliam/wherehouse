# Playtest 6: Wherehouse, practice plus four weeks

I played the practice, then weeks 1 to 3 to win. I threw week 4 away on purpose (closed every day early) to see what losing is like, then replayed it to win. Screenshots are in `shots/`; numbers in brackets are file names.

**Verdict:** Week 1 is good. The SQL is real, and writing one query that fills several slips is satisfying. From Tuesday of week 2 it goes flat: there is nothing left to buy, the slip types repeat, and the rent is covered by Wednesday. I would have quit there.

**What limits this test**
- I knew a little beforehand from my context: the name, that it had stickers, a jar and a saved game, and that earlier playtests existed. I set it aside.
- I write SQL faster and more fluently than the player you described. Someone slower would earn less, so rent may bite harder for them than it did for me.
- I judged from still screenshots a few seconds apart. I did not see animation properly and heard no sound.
- I lost the week 4 warehouse by a wrong click at the end (bug 1), so there was no week 5.

## 1. First impression
I took it for a warehouse game where you type SQL to fetch things off shelves. I knew what to do within seconds: one slip says "Everything you have" and the screen says "Get it all from stock" (001-first). Things matching your query lift off the shelf as you type, which explains the game better than any text (007a, 022).

The practice has a gap. It teaches `where` and `limit`. Its last step says "Three orders. One query can fill more than one." (009), but the hints only solve the first order (010, 011). So it tells you to combine and never shows how, and that is where most of the money is.

## 2. Week by week

| Week | Monday | Before rent | Rent | After rent | Rent covered |
|---|---|---|---|---|---|
| 1 | $40 | $2,069 | $550 | $1,519 | Wednesday, first query |
| 2 | $1,369 | $4,904 | $2,460 | $2,444 | Wednesday, first query |
| 3 | $1,944 | $8,843 | $4,755 | $4,088 | Wednesday, second query |
| 4, lost on purpose | $2,888 | $5,332 | $8,625 | -$3,293 | never |
| 4, replayed | $2,888 | $11,756 | $8,625 | $3,131 | Thursday, first query |

Monday figures are after paying for the growth card (102, 133, 161, 185, 211).

**Week 1**
- New: something every day. Sales questions, duplicates, messy typed calls, scans, "same as last time", payments, longest streak.
- Best: the Machine ran the query I was proud of and filled nothing, because some stock was now listed twice (045). I fixed it that evening and the preview said it would have worked (054a). Friday's one query for three different orders was close behind (095a, 095b).
- Dullest: single-item orders that arrive late in the day (069b).

**Week 2**
- New: returns, "how many different customers", and kits.
- Best: the kits question, which needed real thought (121, 122b).
- Dullest: Monday, with one query to type all day (104). Friday asked two of the same question types as week 1 (126).

**Week 3**
- New: crates, running totals, "what do they buy the most of".
- Best: one query answered four questions for $1,487 (155). Best moment of the whole test.
- Dullest: Monday again, one slip, the same question as the Monday before (140).

**Week 4**
- New: days with no sales, and duplicate scans. Both good (202, 206).
- Losing: the message is clear and fair. "You were $3,293 short. The 16 slips you missed paid $4,122." (185). The Machine alone earned $2,444 that week.
- Replaying: painless, and the slips were different, so it was not a chore. I had lost on purpose, so I can't say how a real loss feels.

## 3. Things I bought
- **Changed how I played:** the Machine, by far. It turns a query into something you own and improve. Bulk deal also pushed me to combine slips.
- **Good but passive:** Early start, Bookkeeper, Forklift, Tip jar, Forklift lane. More money, same play.
- **Pointless for me:** Open late and Good memory. I never used more than 4 queries in a day. Friendly driver saved me $3 the one time I saw it work (124b).
- **Not clear:** Auto sorter. I never saw what it saved me, and free "Tidy up" slips kept appearing after I owned it (080). "Forklift" and "Forklift lane" are different things with nearly the same name.
- **Real choices?** On Monday and Tuesday of week 1, yes, because money was short. After that I bought everything worth having. The weekly growth card is the one lasting choice, because it shows the rent it brings (102).
- **Looking forward:** I wanted the Machine, then Auto sorter, then Forklift lane. That stopped on Thursday of week 1. By Tuesday night of week 2 I owned everything, and the shop stayed empty (119, 143).

## 4. Money
The rent never worried me during a week. It worried me twice for a moment, on seeing the next figure: $550 to $2,460, and $8,625 in week 4. Even the dearest card was covered by Wednesday in week 3.

Costs per query are clear: the preview names the price and the receipt lists every line (095a, 095b). Three things are not clear:
- The shelf price creeps up by itself. Buying Forklift lane said "Searching a shelf costs $5 now" (071), and the next morning it was "$6 today" (080).
- The end-of-day list leaves out purchases and the starting amount, so it does not add up (043).
- If you buy no card, the rent can fall. After paying $8,625, the next was $7,095 (211).

## 5. Messages and hints
Best:
- "No column called itme in calls. Try customer or item." The word is underlined and it costs nothing (065).
- "This morning it would have filled 2 of 2 orders and made $128." (054a)
- "Done, with 2 things nobody asked for. From Monday, putting one back costs $3." (008b)
- Reviews: "Right to the dollar. My accountant sends his love." (099)

Worst:
- "Only a look. Costs $8." I had the right figures in three columns. It did not say why that is not an answer (114).
- "The answer was 420. The answer was 330." Whose? (051b)
- "Start with select or with." for the typo `selct` (063b).
- After `sticker <> 'red'` missed the duck with no sticker, the result was only the cost (082b). The preview had said "Cafe Lux needs 1 more" (082a). Neither points to missing stickers, the thing worth learning.

Hints come in three steps, ending in a full answer (171, 172, 174). They are good. They are also free, so the last step hands over the day's money.

## 6. Scores

| | Wk 1 | Wk 2 | Wk 3 | Wk 4 | Why |
|---|---|---|---|---|---|
| Intuitive | 8 | 7 | 7 | 7 | The shelves explain the queries. How to shape an answer to several questions is never explained. |
| Addictive | 7 | 4 | 5 | 5 | Week 1 has something new and something to buy each day. Later weeks have only the slips. |
| Looks | 8 | 8 | 7 | 7 | Warm and distinctive. It is the same room every week, and crates crowd the lower shelves. |
| Readable text | 7 | 6 | 5 | 6 | Slips and screen are easy to read. Dates on shelf labels are tiny, and unreadable next to "1 twice" (159b, 159-crop). |
| SQL practised | 8 | 7 | 8 | 7 | Joins, anti-joins, windows, running totals, streaks. Repeats become retyping. |
| Chance I'd quit midway | 2 | 7 | 6 | 6 | See below. |

**Where I'd have quit:** Tuesday evening of week 2. I had bought the last two upgrades just to empty the shop, had $2,267 of the $2,460 rent before spending on them, and the Machine was filling the ordinary orders (112).

**Another week after stopping?** Probably not on my own. I would come back for a new kind of question, but the game does not tell me one is coming.

## 7. Five most important changes
1. **Give week 2 onward something to buy.** Best would be more things like the Machine: a second one, or one that answers questions.
2. **Stop repeating slips so soon.** "Which item came back the most" came on Monday in weeks 2, 3 and 4 (104, 140, 170). Mondays need more than one or two slips.
3. **Make the rent matter by Friday.** It was covered on Wednesday three weeks running.
4. **Explain how to answer several questions at once,** and say what is wrong when a correct figure is not accepted.
5. **Move and reword the "Lose this warehouse?" button** (bug 1), and enlarge the shelf dates.

## 8. Bugs
1. **Start over can wipe the game when you aim for Practice.**
   - Steps: on the rent-paid screen, click Start over. It becomes a wider "Lose this warehouse?" button that covers where Practice was (compare 220 and 221). Click that spot within about 3 seconds.
   - Expected: Practice. Saw: week 1, Monday, $40, no way back (222). This cost me week 4.
   - Practice asks the same question (227), so you cannot revisit it without losing your game.
   - On that screen Start over also sits where Workshop was a moment before (099, 102).
2. **A combined answer is refused in some cases with no reason.**
   - Four questions in one `union all` worked in week 3 (154, 155).
   - In week 2, Blue Door appeared in two different questions. The preview named two of the four slips (115).
   - In week 2, two debts plus the streak labelled 'days' named two of three (129). In week 3, item names mixed with counts written as text named two of four (148).
   - I expected all to count, or a reason. I only previewed these three and did not run them, so the result might have differed.
3. **"+ tidy-up" as a reward shows nothing.** I filled three such slips. The receipt says "+ tidy-up" but I saw no change on the shelves and no saving (050b, 111b, 146b).
4. **The Workshop says "Click something to buy it" when nothing is for sale** (143).
5. **"Try week 4 again, with everything as it was on Monday"** brings different slips (170, 190). Money and upgrades did come back. I liked the new slips; the sentence is wrong.
6. **After a reload mid-day,** money, slips and queries left were kept. The line saying what the Machine earned was gone, and so was the text I was typing (067).
7. **Small:** "Sound off" could mean the sound is off, or click to turn it off. Up arrow does not bring back earlier queries (128); I expected it to, though nothing promises it. In week 1, typing tag numbers off the labels fills orders with no real SQL (022, 050b); crates stop this in week 3.

Closing the browser and coming back kept the game exactly (220).

## 9. Not tested
- Week 5 or later, and whether the game ever ends.
- More suppliers and Member cards.
- Losing for real, or running out of queries or money mid-week.
- The $35 charge for putting back many things.
- Sound, animation, other window sizes, phones, other browsers.
- Closing a day early in weeks 1 to 3.

## Follow-up: the Machine
- Fun by week: 9, 3, 2, 2. The fun was writing a general query, watching it fail on something unforeseen, and fixing it.
- Its query changed twice after the first version, on Tuesday and Friday of week 1. Then it was finished and filled both morning orders every day through week 4.
- After that the days were emptier. It took the easy orders and nothing harder replaced them. It made $975 of $3,715 in week 2 and $1,617 of $6,899 in week 3.
- Guess: without it week 1 would score about 5 for addictive, not 7. The later weeks would score about the same.
- Confusing: opening it shows its old query, not the one just run. Wanted a "use my last query" button.
- Guess: a second machine should answer question slips, and new twists should break it every few days. Worth 30 to 40% of a week's rent.
