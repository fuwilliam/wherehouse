# Third playtest, 2026-12-24

A fresh agent who had never seen the game. Played before the bigger monitor and the shelf lesson.

I played the practice and three full weeks, and stopped at the "grow, or RUN for week 4" screen. There were no crashes and no page errors in the console. The browser is closed.

The screenshots named below are in this folder, as .jpg.

## 1. First screen
I understood it straight away: a shelf of things, a slip saying "Everything you have. $5", and a terminal saying "Get it all from stock". I typed `select * from stock`, pressed Cmd+Return, and watched the items fly into the box. Best opening I could ask for.

Three small problems:
- **The limit lesson can be skipped.** Practice 3 is meant to teach `limit`. `select * from stock where item = 'camera'` passes with "Done, with 2 things nobody asked for. From Monday, putting one back costs $3."
- **An empty offer.** After practice it says "Click an upgrade, or RUN for tomorrow", but there are no upgrades (f-1.png).
- **The orders columns are hidden.** The `orders` sign shows no columns. Only Hint says it has `slip, customer, item, qty`.

## 2. Week by week

| Week | Start | Before rent | After rent | Bought |
|---|---|---|---|---|
| 1 | $40 | $1,427 | $877 | Early start, Tip jar |
| 2 | $727 | $4,285 | $3,335 | Forklift, Bookkeeper, Night crew, Forklift lane |
| 3 | $2,735 | $7,270 | $5,665 | Bulk deal, Forklift lane again |

Growing cost $150 after week 1 and $600 after week 2.

**Week 1: excellent.** Almost every day had a new idea:
- duplicates
- questions about sales
- kits
- oldest first
- days with no sales
- longest run of days
- "same as last time"

The surprise "New: with +$25" bonuses were a treat. `partition by (item)`, which gives each item its own labelled shelf, was the best visual moment in the game (n-0.png).

What was wrong or unfair in week 1:
- **A correct double answer was ignored, and I was charged $24.** Monday says "One query that fills 2 slips pays a bonus." On Wednesday I answered both questions in one row: `select (select count(distinct customer) from sales where item='gnome') g, (select min(floor(coalesce(n,0)/k.qty)) …) b`. It showed 3 and 10. Both were right, but there was no pay and no message (o-0.png).
- **Typing the answer pays in full.** I then ran `select 3` and got $60 with no search cost. `select 10` got the $90 slip. Looking around doesn't use up a query, so "look, then type the number" is a real strategy (p-0.png).
- **Search costs on sales are a surprise.** `select * from sales where customer = 'Kai'` took $20 with no cost line. Nothing had said sales counts as 4 shelves (k-0.png).
- **The first tidy-up did nothing for me.** I paid $9 for "Saves about $14 this week". My next query still searched 3 shelves, and by Tuesday the stock was mixed again.
- **Tidying is hard to follow.**
- Clicking the Tidy up slip does nothing, though upgrade slips are clickable. You have to type the command.
- The slip also disappeared after my first query, then came back.
- `cluster by` and `partition by` were sold with the same "Saves about $14" text and no explanation of the difference.
- **The sales tidy-up I paid for on Tuesday seemed gone by Friday.** A query with `where s.customer='Kai'` searched 6 shelves for $48.

**Week 2: good questions, worse room.** The new questions were the best in the game: an old price on a given date, double scans, last seen at door F, and which kits Kai completed. My best query filled three slips for +$947, and that felt great.

- The shelves now look empty. Each shelf shows one item and a number (y-1.png).
- Stickers, tags and dates are no longer visible, but the terminal still says "The date is on the tag" (aa-0.png). That is now false.
- On the double-scan day, the red x2 marks from week 1 were gone too.

**Week 3: a repeat.** Tuesday was week 2's Tuesday with different nouns: a plain order, an "oldest ones" order, an "every X without a Y sticker" order with tidy-up, and "how many different customers bought". I pasted old queries and changed a word. I saw one new question all week ("How many boomboxes have we sold so far?"), and it was easier than the earlier ones.

- **Putting things back became brutal without warning.** I ran `select * from stock` on purpose. It filled 3 slips and printed "Put 39 things back -$1,493", then "Clean SQL +$5", for a total of -$876 (ap-0.png). One extra cost $8 later that week. I was only ever told $3, so 39 of them costing $38 each looks like a bug.
- **A free tidy-up made things worse.** "This one is free. alter table stock cluster by (item)" replaced my one-item-per-shelf layout. Clocks then sat on two shelves, and a clock query cost 2 searches instead of 1 (aq-0.png, then ar-0.png and as-0.png).

## 3. The step between weeks
The card reads: "Deeper shelves. Twice the stock, bigger orders, better pay. Rent goes up to $950. -$150."

- **Did I understand it?** Yes, the words are clear.
- **Did I want it?** The first time, yes. By the third time it was the same card at $2,000 and I shrugged.
- **Is it a real choice?** No. It's one card, and it doesn't say what happens to rent if you refuse.
- **Did the next week feel different?** The purchase made the room look emptier, which is the opposite of growing. Week 2 felt different because of its questions, not because of what I bought. Week 3 was the same with bigger numbers.

## 4. Rent and how I wrote queries
Rent was never in doubt:
- **Week 1:** I had $604 by Wednesday night, against $550.
- **Week 2:** one query on Monday took me past it.
- **Week 3:** I had it before Monday started.

I normally used 3 of the 5 queries, so "Open late" and "Good memory" were worthless. The only day I came down to my last query was week 2 Wednesday, and it was the most exciting day of that week.

I did change how I wrote. I moved to one big `union all` with `with` blocks, because of the combined-slip bonus and "Early start". That is a good push, but it comes from the bonuses, not from the size of the stock. Doubling the stock never forced a different query. I just changed `limit 5` to `limit 18`.

## 5. Messages
- **Best:** "A date needs an int here. Write cast(row_number() over (...) as int)." It gave the exact fix and cost nothing.
- **Close second:** "Old Mill School: 2 too many. The same tag at the same door and time is a double. The lowest scan stays." The slip itself should say that, though.
- **Worst:** no message at all for the correct double answer above.
- **Next worst:** "Nobody asked for this." It doesn't say what was wrong.

## 6. Scores
- **Intuitive: 8.** The first minute is superb, but tidying and shelf costs are never properly explained.
- **Addictive: 6.** Weeks 1 and 2 pulled me along, and week 3 did not.
- **Looks: 8.** It's lovely until the shelves empty out in week 2.
- **Readable text: 7.** The terminal is good, but tag numbers, sticker names, slip labels and upgrade text are small.
- **Chance I'd quit midway: 5.** Low in weeks 1 and 2. On my own time I'd have quit on **week 3 Tuesday**, because the rent was already covered and the questions were last week's.
- **Learned or practised SQL: 8.** Real practice with window functions, anti joins, dedupe and point-in-time lookups, but typing constants undermines it.

Would I play a week more? No, not as it stands. I would if week 4 showed me something new on the shelf or in the questions.

## 7. Five changes, most important first
1. Make each growth step change the work, not the count: a new table, a second room, a new kind of order. Offer two or three different cards.
2. Make money matter. Rent should be uncertain until Thursday or Friday, and leftover cash needs something worth buying.
3. Make growth look like growth: full shelves, with a way to see stickers, dates and doubles again.
4. Fix answer checking. Accept two answers in one query or say why not, and don't pay for `select 3`.
5. Be honest about costs. Show the put-back price and how it rises, show the cost of looking at sales, say what `cluster` and `partition` each do, and never offer a tidy-up that is worse than what I have.

## 8. Bugs
- Correct two-answer query ignored and charged: o-0.png
- Constant accepted as an answer: p-0.png
- 39 put-backs cost $1,493, and one cost $8: ap-0.png, au-0.png
- "Clean SQL +$5" awarded to `select * from stock` on an $876 loss: ap-0.png
- Free tidy-up downgrades the layout: aq-0.png, ar-0.png
- "The date is on the tag" when it isn't: aa-0.png, ao-0.png
- "Click an upgrade" with none shown: f-1.png
- After buying the growth card, the terminal still says "You have $877" while the top shows $727: y-0.png
- Monday of weeks 2 and 3 never states the shelf price: z-2.png, am-0.png
- "Forklift lane" was offered again in week 3 after I already owned it. It doesn't say whether it stacks: ap-2.png
- Smaller things:
- The kits table's columns don't line up on the "office" rows, and "4 more rows" hid the beach kit I needed: n-1.png
- The same review jokes repeat constantly ("My husband says we didn't need them", "Unheard of").

## Not tested
- Failing the rent, running out of queries, or refusing to grow.
- "Start over", "Skip practice", the "Practice" button and sound.
- Arrow keys, Tab and mouse editing in the terminal.
- Other screen sizes, and anything past week 3.
- One long sitting. I reloaded the page between steps. Progress always survived, but I can't judge the pacing of a continuous session.
- The two-slip bonus on the shared-item slips ("They can't get the same ones") any other way. I always used one `limit` for the combined count, which sidesteps the puzzle.
