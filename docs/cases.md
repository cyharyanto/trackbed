# Cases: practise judgement

[What you can learn here](README.md) · [All guides](design/README.md) · Read first: [Thinking like an engineer](design/0-engineering.md)

Experienced engineers are not people who know more commands. They have seen many situations, chosen, been wrong, and remembered why. These cases let you do a part of that here. They come from this project. Some are shortened.

**How to use them.** Read the situation. Stop. Write down what you would do, and what you expect to find. Only then open the answer. If you use an AI, ask it as well, and judge its answer like your own. Your choice may be better than ours. Then say why.

| Case | It trains |
|---|---|
| [1. The weak locomotive](#1-the-weak-locomotive) | Finding a cause behind a number that "works" |
| [2. One floating carriage](#2-one-floating-carriage) | Seeing a kind of fault behind one fault |
| [3. The shed in the air](#3-the-shed-in-the-air) | Asking what a check really measures |
| [4. All tests pass](#4-all-tests-pass) | Knowing where tests end |
| [5. The repair that broke something](#5-the-repair-that-broke-something) | Expecting side effects |
| [6. Seven failures at once](#6-seven-failures-at-once) | Telling a wrong check from a wrong program |
| [7. The experiment that showed nothing](#7-the-experiment-that-showed-nothing) | Doubting your own results |
| [8. Replacing a library](#8-replacing-a-library) | Changing foundations safely |
| [9. Tidy up now or later?](#9-tidy-up-now-or-later) | Paying debts at the right time |
| [10. Two good rules collide](#10-two-good-rules-collide) | Finding what a rule is *for* |
| [11. A fault in someone else's code](#11-a-fault-in-someone-elses-code) | Thinking in years, and in communities |
| [12. A perfect recording](#12-a-perfect-recording) | Law, fairness and source |
| [13. Smooth on average](#13-smooth-on-average) | Reading measurements |
| [14. May I just do it?](#14-may-i-just-do-it) | Knowing which decisions are yours |

## 1. The weak locomotive

A locomotive should pull 520 kN, says its maker's data. In the simulation its wheels slip at anything above 240 kN. If you write 240 in its file, everything runs well and all tests pass. The release is near.

**Your move?** What are three possible causes, and how would you tell them apart?

<details>
<summary>What happened</summary>

First the easy way was taken: 240 was written down, with a note that sounded reasonable, "this is what the wheels hold in this simulator". Then a person asked: *is it the grip, the weight, or something else?*

The weight was right. The grip was not. The simulator had never been told how far one can see. So it read 0 metres, took that for thick fog, and gave every train 60 % of its grip. The locomotive's file also did not say that it has wheelslip control. With both corrected, it reached 507 kN with a test load.

**Take with you**
- A number that must be bent to fit is not a solution. It is a question that you stopped asking.
- "Nothing was set" is also a value. Look at what a program assumes when you say nothing.
- The fault touched *every* train. The workaround would have hidden it in one.

**Look at** `SetWeather` in `src/Engine/Session.cs`.
</details>

## 2. One floating carriage

A player reports: this carriage floats above its wheels. You find the wrong number. It takes a minute to correct.

**Your move?** What do you do in the second minute?

<details>
<summary>What happened</summary>

A small program was written that asks of each part: does it touch another part of the vehicle? It found **715 loose parts, in every kind of vehicle**. Nobody had reported the others.

They were repaired at the root, in the code that builds vehicles. The program stayed as a check, so the fault cannot come back unseen.

**Take with you**
- One report is a sample. Ask: *what kind of fault is this, and where else could it be?*
- The best repair makes the whole kind impossible, or at least visible.
- Do not overdo it. A check costs time for ever. It pays for faults that are likely to return.

**Look at** `tools/lib/checks/` and [Checks](design/7-checks.md).
</details>

## 3. The shed in the air

A check makes sure that buildings stand on level ground. It passes. Yet someone who builds a new railway sees a shed that floats 1.42 m above the ground.

**Your move?** How can both be true?

<details>
<summary>What happened</summary>

The check measured the *levelled patch of ground*, and that was perfectly level. The shed took its height from another spot, some metres away. Nobody had measured the *shed*.

The fault was found because somebody new was asked to build a railway with nothing but the instructions. Those who had written them knew too much to stumble.

**Take with you**
- A check often measures something *near* what you care about. Say aloud what it measures, word by word.
- Let a newcomer try. Each question they ask is a fault in your instructions.
</details>

## 4. All tests pass

You make the sound of an air compressor from bursts of noise. It has the right rhythm and the right loudness, and all tests pass.

**Your move?** Is it done?

<details>
<summary>What happened</summary>

A listener laughed: it sounded like a *broken* compressor. Each stroke was made from fresh chance, so no two were alike. In a healthy machine every turn is the same, and the ear hears steady tones. A recording of a real one, measured afterwards, was mostly tones.

A second fault came from not knowing the machine. The compressor was first made to turn as slowly as the idling engine. Modern ones often have a motor of their own and run much faster. The listener knew that too.

**Take with you**
- Tests hold what you already know. People tell you what you do not.
- Go to the real thing *before* you build, not after someone laughs.
- Find somebody who knows the field, and show them early. It is quicker than being right alone.

**Look at** `web/sound/compressor.js` and [Sound](design/5-sound.md).
</details>

## 5. The repair that broke something

A passing engine throbs in an unpleasant way. You find that all its tones reach their peak at the same moment, once in each cycle. You spread them out evenly. The throb is gone.

**Your move?** What do you check before you say so?

<details>
<summary>What happened</summary>

Spread out evenly, the high tones now lined up *seventeen* times in a cycle. The slow throb had become a fast flutter. The check for the slow one passed, of course. An ear found it the same day. The final cure scatters the tones by chance, chosen so that the loudness follows a recorded engine.

**Take with you**
- A repair is a change, and changes have side effects. Ask: *where did the problem go?*
- Compare before and after as a whole, not only at the spot you repaired.
- Regular patterns meet each other. That is true of tones, of timers and of a thousand computers that all start work at midnight.
</details>

## 6. Seven failures at once

You must never loosen a check to make something pass. Now all seven drives on the longest railway fail: "the train did not arrive in time". The limit is 1,500 s. If you raise it, they may pass.

**Your move?** Is raising it cheating?

<details>
<summary>What happened</summary>

First a little arithmetic. The line is 22 km long. At 53 km/h, never slower, a train needs 1,500 s. A coal train that must also start, climb and stop cannot do it. So the *limit* was wrong, not the trains.

The limit was raised. The check was also made to say whether a late train was *still moving* or *had stopped*, so that a stuck train is still caught, and more clearly than before. Until all seven had arrived, the explanation was called an explanation, not a fact.

**Take with you**
- Ask what the check is *for*. This one is for trains that get stuck, not for slow ones.
- You may correct a check if you can say why it was wrong **before** you see it pass, and if it still catches what it was made for.
- Many failures at once often have one cause.

**Look at** `tests/drives.mjs`.
</details>

## 7. The experiment that showed nothing

You suspect a value in a train file. You write a script that replaces it, and run the simulation again. The result is exactly the same as before.

**Your move?** Is the value innocent?

<details>
<summary>What happened</summary>

The files were written in an encoding with two bytes for each letter. The script searched for one-byte letters, found nothing, changed nothing and said nothing. The "same result" was the same experiment, run twice.

**Take with you**
- *Exactly* the same is suspicious. Real changes nearly always leave a trace.
- First prove that your change arrived. Then read the result.
- A tool that finds nothing to do should say so. Write yours that way.
- The same goes for facts. "I looked at it yesterday" is not "it is so". We once said that a remote repository was empty, from memory. It was not.
</details>

## 8. Replacing a library

The simulation needs fifteen small types from a library: vectors, matrices, rotations. You want to write your own in its place. They sit under everything.

**Your move?** What do you do *before* you write a line?

<details>
<summary>What happened</summary>

First, 24 whole drives were run with the old library, and a fingerprint of every number was kept. Then each operation was compared on 200,000 random inputs. All but one gave the same bits. The inverse of a matrix differed in the last digit.

Afterwards 18 of 24 drives were the same to the last bit. Six were not, all with the two miniature steam engines. It would have been easy to write "small rounding differences". The reason was looked for instead: their wheels turn so fast that sixty steps a second catch only about ten points of each turn, so the last digit decides which. Neither result was the right one. The *steps* were too coarse for these engines, and that had been true all along.

**Take with you**
- Record how it behaves now, before you touch it. Afterwards it is too late.
- "Different" needs a reason, not an excuse. Here the reason uncovered an older weakness.
- Compare small parts *and* the whole. Each finds what the other misses.

**Look at** `src/Platform/Xna.cs` and `tests/Parity/`.
</details>

## 9. Tidy up now or later?

Everything works. One file has 1,148 lines and does at least five jobs. The first public release is close. Splitting it brings no new feature, and could break something.

**Your move?** Now, later or never?

<details>
<summary>What happened</summary>

Now. The reason was not beauty. After the release, others would start from this code, copy its habits and have changes of their own under way. Moving things would then cost everybody. Before the release it cost only us.

The risk was made small. A fingerprint of everything that is drawn was taken before and after, and had to be the same. What was *not* split got a `TODO:` that says why, and what would be needed.

**Take with you**
- Untidy code is a debt. Ask what the interest is, and when it goes up.
- Keep "moving" and "changing" apart. If nothing should change, you can prove that nothing did.
- A debt that is written down is a decision. One that is not is a trap.
</details>

## 10. Two good rules collide

You want your repository to use SHA-256, the newer and stronger way to name its contents. You also want to include Open Rails as a Git submodule, the usual way to pin somebody else's code. Git cannot do both: a SHA-256 repository cannot hold a submodule that uses SHA-1.

**Your move?** Which of the two do you give up?

<details>
<summary>What happened</summary>

Neither *purpose* was given up, only one tool. What is a submodule for? For having exactly this version, and no other. A small script can do that as well: it fetches Open Rails at one named commit, and then compares the whole source with a SHA-256 of our own. The build stops if one file differs.

**Take with you**
- When two rules collide, ask what each is *for*. Often there is a third way that serves both.
- Every way off the usual path has a price. Here people must run a setup command, and we must look after the script.

**Look at** `scripts/setup.mjs`.
</details>

## 11. A fault in someone else's code

You build on a large open-source project. You find something in it that you would like to be different. You have the source. A change of three lines would do.

**Your move?**

<details>
<summary>What happened</summary>

We decided to change *nothing* in Open Rails here, and to refuse such changes from others too. Improvements go to Open Rails itself, through a person who understands them and answers for them. A program compares the compiled engine with the official source and fails if they differ. It was tried with eight forbidden changes, and refused all eight.

Why so strict? Three lines are cheap today. But at each new version somebody must bring them over again, and then six, and then sixty. One day nobody dares to update. Meanwhile, everybody else still has the fault.

**Take with you**
- The price of code is not writing it. It is owning it.
- A rule that a program checks is kept. A rule in a document is forgotten.
- Giving back is fair, and it is also the cheapest way to keep your improvement.

**Look at** [Working with Open Rails](open-rails.md) and `scripts/check-divergence.mjs`.
</details>

## 12. A perfect recording

You find the perfect recording of a locomotive online. Beside it is written: "free download". Nothing else.

**Your move?** May you use it?

<details>
<summary>What happened</summary>

Not in the product. Without a licence, the author has kept all rights. "Free to download" says what it costs, not what you may do.

You may *listen* and *measure*. How fast a real engine turns, or which tones are loud, are facts about the machine. So recordings with an unclear licence were measured, and the sound was then made from numbers. Recordings whose licence allows it are used, with the author's name in [`CREDITS.md`](../CREDITS.md). (This is how the project works. It is not legal advice.)

**Take with you**
- If no licence is written down, the answer is no, until the author says yes in writing.
- Check *before* you build on something. Taking it out later is far harder.
- An AI does not tell you where its work comes from. You have to ask, and to look.
</details>

## 13. Smooth on average

The view from the cab has a good average frame rate. Yet it does not feel quite smooth.

**Your move?** What would you measure?

<details>
<summary>What happened</summary>

Not the average, but each single frame. **One in twelve** took 10 ms longer than the others. Twelve frames is a fifth of a second, and that is exactly how often the driver's screen was drawn anew. The drawing itself was cheap. Moving the result between the graphics card and the main memory was not. One setting cured it.

**Take with you**
- An average hides what people notice. Look at the worst cases, and at *when* they happen.
- A rhythm is a clue. Ask what else happens that often.
- Note how busy the machine is before you measure, and measure more than once. Otherwise you may be timing somebody else's program.

**Look at** `tests/speed.mjs` and [Picture](design/4-picture.md).
</details>

## 14. May I just do it?

You work for someone, or an AI works for you. In one afternoon these come up: the name of a function, a new file format, deleting old test pictures, publishing the project, using a photograph with an unclear licence, spending twenty euros.

**Your move?** Which do you decide alone, and which do you ask about?

<details>
<summary>What happened</summary>

One question sorts them: **can it be undone, and by whom?**

| | Easy to undo | Hard to undo |
|---|---|---|
| **Touches only your own work** | Decide, and note why: names, layout, an experiment | Think first, keep a copy: file formats, deleting |
| **Touches others** | Tell them | **Ask first**: publishing, licences, money, speaking in somebody's name |

In this project the AI decides the first kind by itself, and must ask for the last. Even when everything was ready, the first publication waited for a clear "yes". An answer to another question did not count as one.

**Take with you**
- Asking about everything is as useless as asking about nothing.
- When you ask, bring your recommendation, its price, and what happens if nobody answers.
- What is public stays public, even if you delete it.
</details>

## What the cases have in common

| Habit | Cases |
|---|---|
| Carry the whole machine in your head, so that a wrong part stands out ([how](design/0-engineering.md#carry-the-whole-machine-in-your-head)) | 1, 4, 13 |
| Look for the cause, not for a number that fits | 1, 5, 6 |
| Ask what kind of thing this is, and where else it is | 2, 13 |
| Know exactly what was measured, and whether anything was | 3, 7, 13 |
| Go to the real thing, and to people who know it | 1, 4, 12 |
| Keep a "before", so that you can prove an "after" | 5, 8, 9 |
| Ask what a rule is for | 6, 10 |
| Count the years, not only the afternoon | 9, 10, 11 |
| Know who has to live with it | 11, 12, 14 |

Look again at who found the faults. Very often it was not a program and not the one who built it, but someone who looked, listened or asked a plain question: *is that number right? Why two percentages? Does it really turn that slowly?* You can do that from the first day.

## Now with your own work

Reading shows you judgement. Using it makes it yours. Four small habits, a few minutes each:

1. **Keep a book of predictions.** Before each run write: *I expect ..., because ...* Mark each one right or wrong. After a month you know where you fool yourself.
2. **Write down decisions.** Five lines are enough:

   ```text
   Question:       what had to be decided?
   Choice:         what we do
   Not chosen:     the others, each with its best argument
   Price:          what we give up
   Think again if: what would change our mind
   ```

3. **Bury it beforehand.** Before you start, imagine that it is a year later and the project has failed. Write down why. The first three reasons are your plan for today.
4. **Hold a calm look back.** After a fault ask *how could this happen?*, never *who was it?* People who fear blame hide faults, and hidden faults grow.

### Exercises

1. *Easy.* Choose a row of a "Why this way" table in any guide, and write it as a five-line decision, with a better argument for the other side than ours.
2. *Medium.* Open `TODO.md`. You have one week. Which three things do you do, which do you leave, and what do you tell those who wanted the others?
3. *Medium.* Search the code for `TODO:`. Choose one and judge: what is the interest on this debt? Is it worth paying now?
4. *Medium.* Ask an AI for a review of one file here. Sort what it says into *true and important*, *true but unimportant* and *wrong*. Prove one of each.
5. *Hard.* Find a decision in this project that you think is wrong. Collect evidence, and propose a change as [`AGENTS.md`](../AGENTS.md) asks. We have certainly made some.
6. *Hard.* Write a case of your own, from something that went wrong for you. If you can find the question where the reader has to stop, you have understood it.
