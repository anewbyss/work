# Testing and build help with Shortcuts and Siri

SparkInk Notes adds its own actions to the Shortcuts app. These three Shortcuts turn them into a test loop.
Each one ends by copying a report, ready to paste back into the chat where the app is being built.

The app's actions are listed in Shortcuts under **SparkInk Notes** once the app has been run at least once.
**Use Model** is Apple Intelligence's action (iPadOS 26, under **Apple Intelligence** in the action list).
Without it, leave that step out: the report is still copied.

## 1. SparkInk Test: run every check and summarise

| # | Action | Settings |
|---|--------|----------|
| 1 | **Get SparkInk build info** | |
| 2 | **Run SparkInk checks** | Part: Everything |
| 3 | **Use Model** | Model: On-Device. Prompt below, with *Run SparkInk checks* where it says REPORT |
| 4 | **Text** | *Build info* ⏎⏎ *Response* ⏎⏎ *Run SparkInk checks* |
| 5 | **Copy to Clipboard** | *Text* |
| 6 | **Show Result** | *Response* |

Prompt for step 3:

> This is a test report from an iPad app. Each line starts with PASS, FAIL or SKIP.
> If every line is PASS or SKIP, reply "All checks passed." Otherwise list each FAIL line exactly
> as written, one per line, with no advice and nothing added. REPORT

Siri: name the Shortcut "SparkInk Test" and say "Hey Siri, SparkInk Test".

## 2. SparkInk Build Errors: when Swift Playgrounds won't build

First take a screenshot of the error list in Swift Playgrounds (tap the red badge to open it).

| # | Action | Settings |
|---|--------|----------|
| 1 | **Get Latest Screenshots** | Get 1 |
| 2 | **Extract Text from Image** | *Screenshots* |
| 3 | **Use Model** | Model: On-Device. Prompt below, with *Text from Image* where it says ERRORS |
| 4 | **Text** | *Response* ⏎⏎ Raw: ⏎ *Text from Image* |
| 5 | **Copy to Clipboard** | *Text* |
| 6 | **Show Result** | *Response* |

Prompt for step 3:

> This text was read from a screenshot of Swift compile errors. List each error as
> "File.swift line N: message", copying file names, line numbers and messages exactly.
> Leave out warnings. Do not explain or suggest fixes. ERRORS

The raw text is copied too, in case the model drops or misreads a line.

## 3. SparkInk End-to-end: write, convert, export, clean up

| # | Action | Settings |
|---|--------|----------|
| 1 | **Make a SparkInk test notebook** | |
| 2 | **Convert the SparkInk test notebook** | |
| 3 | **Export a SparkInk notebook as PDF** | Notebook name: *Make a SparkInk test notebook* |
| 4 | **Quick Look** | *PDF* (look: four pages, four kinds of paper, one line of ink each) |
| 5 | **Delete SparkInk test notebooks** | |
| 6 | **Copy to Clipboard** | *Convert the SparkInk test notebook* |
| 7 | **Show Result** | *Convert the SparkInk test notebook* |

## The loop

1. Get the new zip into Files, unzip it, open it in Swift Playgrounds and press **Run**.
   The shelf shows the build ("Build 1.2 round 3"); it should match the one named in the chat.
2. It won't build: run **SparkInk Build Errors** and paste.
3. It builds: run **SparkInk Test**, then **SparkInk End-to-end**, and paste both.
