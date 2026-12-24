# Playtest 4: practice and three full weeks

Screenshots are in this folder. I know SQL well, so read my difficulty notes as a strong player's. Game sound was on during practice and the start of Monday, then off for the rest.

## 1. First impression
A warehouse where I am the picker and SQL is the forklift. The first screen made that clear with one slip, one shelf and one sentence ("A new customer wants everything you have. Get it all from stock."). I knew to type `select * from stock` at once (01-first.png). Practice is short and well ordered: all, where, text, limit, several orders (04, 06, 07, 08).

## 2. Week by week

| | Monday start | Before rent | Rent | After rent | Rent covered |
|---|---|---|---|---|---|
| Week 1 | $40 | $1,582 | $550 | $1,032 | Wednesday, first query ($577) |
| Week 2 | $882 | $5,549 | $2,380 | $3,169 | Wednesday, first query ($3,023) |
| Week 3 | $2,669 | $7,076 | $4,545 | $2,531 | Wednesday, second query ($4,552) |

**Week 1.** Bought Bookkeeper, Early start, Forklift, Bulk deal, Tip jar, Friendly driver, plus one $9 tidy-up. New: nulls, doubles and `sales` (Tue), `payments` and "same as last time" (Wed), `shipments`, dates and count distinct (Thu), duplicate scans and longest run of days (Fri). The best week, something new every day. Tuesday and Friday are big jumps. Missed one slip ($127). Part of that was my fault: my script sent the same wrong query twice, and the game charged $40 again without comment (36.png).

**Week 2 (Deeper shelves).** Bought Night crew, Forklift lane, Good memory, one $19 tidy-up. New: crates with counts, prices on a date, last seen at door A, kits. Best moment of the session: one query for three slips paid $1,086 (48.png). Dull: upgrades. By Thursday only two were left and I wanted neither (55.png).

**Week 3 (Returns desk).** Bought nothing during the week. New: `returns`, days with no sales. Dull: Tuesday was nearly the same as week 2 Tuesday, down to "What did a plant cost on July 9?" (67.png against 43.png). Longest run and kits came back too. The same two upgrades were offered every evening.

## 3. The step between weeks
- I understood it: three cards, each with a price and the new rent (38.png, 61.png). "LATER" on the other two is reassuring.
- It was a real choice the first time. Deeper shelves meant $2,380 rent against $1,665, and I hesitated.
- "Better pay" has no number, so I could not weigh it against the higher rent.
- Deeper shelves changed the whole week. Returns desk changed two slips all week (net spend on Monday, most returned item on Wednesday) and otherwise felt like week 2.
- Rent offered with no card was $1,490, then $4,055, then $3,525. It went down after week 3, when I had less cash. My guess is that it depends on the cash you hold, which would make saving pointless. The screen does not explain it.

## 4. Money
- Rent never worried me. It was covered by Wednesday all three weeks, so Thursday and Friday had no tension.
- Costs were mostly clear. The line under the query ("Fills 3 slips. Earns $666, $232 of it for 3 at once.") is the best thing in the game.
- Gap: a useless query shows only "Nobody asked for this." with no price. Mine then cost $44 (49.png).
- `select * from stock` is too safe. Its preview was +$425 on week 2 Monday (41p.png), +$365 on Tuesday and +$423 on Wednesday. I had Friendly driver, which helps.
- Five queries a day was a limit only once, on week 1 Friday. "Open late" and "Good memory" therefore feel worthless.

## 5. Messages
Best:
- "A date needs an int here. Write cast(row_number() over (...) as int)." It cost no query (33.png).
- "Kai: 2 too many. The same tag at the same door and time is a double. The lowest scan stays." (35.png)
- "Hotel Miro: that's not it. One sale can be for several pieces, see qty." (19.png)
- "I argued with this number for an hour and lost."

Worst:
- "Hotel Miro: that's not it." Nothing more, for an inner join where a left join was needed, on the new table I had just paid for (64.png).
- "Nobody asked for this." No cost shown.
- First Hint: it repeats the slip and the column names (65.png). The second gives the full answer, free (65b.png). There is nothing in between.
- "4 boomboxes, on time. I had my angry voice ready." Shown three times on one screen (55.png).
- Kai asking "What did Kai spend with us?" (70.png)

## 6. Scores
| | /10 |
|---|---|
| Intuitive | 8 |
| Addictive | 7 (week 1: 8, week 3: 5) |
| Looks | 9 |
| Readable text | 7 |
| Chance I'd quit midway | 4: week 3 Tuesday, when the slips repeated and no upgrade was worth buying |
| SQL practised | 9 |

A beginner would more likely quit on week 1 Tuesday (nulls, doubles and a second table together) or Friday (longest run of days). That is a guess.

Readability: week 1 dates run into the tag number, "tag 3502026-06-27" (29.png). Week 2's "Jun 3" style is much better. The "1 twice Jun 13 to Jul 12" label is tiny (81.png).

SQL used: where/and/or/in, null handling, distinct, limit, order by, sum, count distinct, group by, having, left join, anti join, subqueries, with, union, row_number, consecutive days, latest row per group.

## 7. Five most important changes
1. Stop the preview giving away answers. For "same as last time" I typed items until it said "Fills Mrs Okafor. Earns $101." The proper subquery earned $89. (bug 1)
2. Make rent matter until Friday, and make `select * from stock` a poor choice.
3. Give upgrades something to do after week 1: new ones each week, and a reason to want more queries.
4. More variety from week 3: do not repeat last week's Tuesday, longest run or kits, and never show one review twice on a screen.
5. Better help on hard questions: a middle hint, and a specific message for the inner join mistake on returns.

## 8. Bugs

**1. The preview reveals the answer to "same as last time".**
Steps: week 1 Wednesday, after the second query Mrs Okafor wants 3 of "null". Type, without running, `select * from stock where item='gnome' limit 3`, then the same with camera.
Expected: no confirmation before running. Saw: gnome and clock "Nobody asked for this.", camera "Fills Mrs Okafor. Earns $101." No cost, no query used. (Text read from the page, no screenshot.)

**2. A correct answer is ignored when two questions are asked together.**
Steps: week 3 Wednesday, slips "What did Kai spend with us?" and "Which item came back the most, counting pieces?". Run `select (select sum(price*qty) from sales where customer='Kai'), (select s.item from returns r join sales s on s.receipt=r.receipt group by s.item order by sum(r.qty) desc limit 1)`.
Expected: both paid. Saw: only Cafe Lux paid, nothing said about Kai. Running the first part alone was then accepted (725) and paid $132 (71.png, 73.png).
The same shape paid both on week 1 Wednesday, week 2 Thursday and week 3 Friday (23.png, 80.png). Guess: the two parts using different tables confuses the matching.

**3. The week summary changes the rent already paid.**
Steps: finish week 1, note "Upgrades -$310, Rent -$550" (38.png), click Deeper shelves for $150.
Expected: Upgrades -$460, Rent -$550. Saw: Upgrades -$130, Rent -$880 (39.png). The total was right.
It did not happen with Returns desk after week 2 (62.png) or Deeper shelves after week 3 (85.png). Guess: week 1's rent is recalculated at the new size ($550 x 1.6 = $880).

**4. Small things seen**
- The practice hint says "stock has tag, item, shelf." while the sign also shows sticker (05-hint.png).
- The week 1 Wednesday hint lists an `arrived` column that the sign does not show (25a.png).
- YOURS and LATER stamps cover the rent on the cards (39.png).
- Running the same wrong query again charges full price with no warning (36.png).

**Not a bug:** a free tidy-up earned on Tuesday of weeks 2 and 3 appears the next morning. I thought it was lost.

## 9. Not tested
- Losing a week, or being unable to pay rent.
- Playing on past week 4 Monday. I only looked at it.
- More suppliers and Member cards.
- Reloading, saved progress, Skip practice, Practice from the menu, Close for today.
- Confirming Start over. It asks "Lose this warehouse?" first, which is good (87.png). I stopped there.
- The $44-each charge for returning too much. I never triggered it.
- Sound quality, other window sizes, touch, other browsers.
- A real beginner's experience.
