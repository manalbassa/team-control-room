# Team control room

A private web page that shows your team's numbers against the quarter's targets, and refreshes itself every morning. It runs in your own Google account and only you can open it.

**Start here: [the setup guide, step by step](https://manalbassa.github.io/team-control-room/setup-guide.html)** (a web page with pictures and Copy buttons). To show others what it is, open **[how it was made](https://manalbassa.github.io/team-control-room/how-it-was-made.html)**.

Every morning Salesforce emails you the team's table at 4 am (Barcelona time). A small Google script reads that email between 5 and 6 am and updates the page. The page shows the time in Barcelona, Dublin, Riyadh and Dubai, and every time on it is Barcelona time, on the 12-hour clock. Nobody has to do anything.

Claude sets it all up for you. You sign in where asked and press four buttons.

## Before you start

You need:

- **A Claude plan that includes Claude Code**: Pro, Max, Ultra, Team or Enterprise. On a company plan, the Chrome extension may need to be switched on by your Claude administrator.
- **Google Chrome**, signed in to your **work Google account** and to **Salesforce**. Safari does not work for this.
- **The private details file.** A colleague shares a file called "Team control room - setup details (private)" with you in Google Drive. Check it is in Drive under "Shared with me".
- **CRM Analytics** (Analytics Studio) in your Salesforce account.
- About an hour. Most of it is Claude working while you watch.

## 1. Install Claude Code (once)

**Mac:** press Cmd + Space, type `Terminal` and press Return. Paste this line and press Return:

```
curl -fsSL https://claude.ai/install.sh | bash
```

**Windows:** press the Windows key, type `PowerShell` and press Enter. Paste this line and press Enter:

```
irm https://claude.ai/install.ps1 | iex
```

It shows no progress while it downloads: wait until it finishes. Then close the window and open a new one.

**If the new window says `claude` is not found** (or "not recognized"), the installer could not add itself to your computer's list of programs. Fix it once:

- Mac: paste `echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc`, press Return, then close the window and open a new one.
- Windows: paste these two lines, press Enter, then close the window and open a new one:

```
$currentPath = [Environment]::GetEnvironmentVariable('PATH', 'User')
[Environment]::SetEnvironmentVariable('PATH', "$currentPath;$env:USERPROFILE\.local\bin", 'User')
```

## 2. Add Claude to Chrome (once)

In Chrome, open the [Claude extension in the Chrome Web Store](https://chromewebstore.google.com/detail/claude/fcoeoabgfenejglbffodgkkbkcdhcgfn), click "Add to Chrome", and sign in to it with the same Claude account.

## 3. Start Claude

This line makes a folder for the setup, goes into it and starts Claude. Paste it and press Return (Mac) or Enter (Windows).

**Mac (Terminal):**

```
mkdir -p ~/team-control-room-setup && cd ~/team-control-room-setup && claude --chrome --model claude-opus-5-5 --effort max
```

**Windows (PowerShell):**

```
New-Item -ItemType Directory -Force "$HOME\team-control-room-setup" | Out-Null; Set-Location "$HOME\team-control-room-setup"; claude --chrome --model claude-opus-5-5 --effort max
```

What it means: `--chrome` lets Claude use your Chrome, where you are already signed in; `--model claude-opus-5-5` picks Opus 5.5, the most capable model; `--effort max` asks it to think as carefully as it can, for this session.

The first time, a browser window opens so you can sign in to Claude. If Claude asks whether you trust the files in this folder, choose Yes. If it asks to use your browser, choose "Yes, use my browser". On a Mac, if a box asks whether Terminal may open files in your Downloads or Documents folder, choose Allow.

## 4. Paste this sentence

```
Set up my team control room from https://github.com/manalbassa/team-control-room. Download the repository, read SETUP.md from your downloaded copy in full before you start, then follow it step by step.
```

Claude explains each step as it goes. You will:

- sign in where a page asks you to;
- press **Allow** when Google asks for permission for your new script (if Google shows a tick box for each permission, tick **Select all** first);
- press **Save** in Salesforce for the new dashboard, then **Save** and **Subscribe** for the daily email.

At the end, a page opens on your computer with your control room's link. Open it and bookmark it.

## Questions Claude asks

Claude Code asks before it runs a command or uses a website for the first time. For this setup, answer Yes. If something looks unrelated to the control room, answer No and ask Claude why.

## If something goes wrong

- **"Browser extension is not connected", or Claude cannot see Chrome:** type `/chrome` in Claude and choose "Reconnect extension". The first time, it may also need Chrome to be closed and opened again.
- **Claude stopped halfway** (for example, a usage limit): start it again from the same folder with `--continue`, and it picks up where it stopped. Mac: `cd ~/team-control-room-setup && claude --continue --chrome --model claude-opus-5-5 --effort max`. Windows: `Set-Location "$HOME\team-control-room-setup"; claude --continue --chrome --model claude-opus-5-5 --effort max`.
- **The page says "Sorry, unable to open the file at present":** it opened in another Google account. Open it in a Chrome window where only your work account is signed in.
- **One morning the page says "Not updated today" or "The last update did not work":** start Claude as in step 3 and paste:

```
Check my team control room: download https://github.com/manalbassa/team-control-room, read SETUP.md from your copy, and follow its section "Checks and fixes".
```

- **A new quarter:** start Claude as in step 3, paste the sentence below, and give it the new targets and forecasts:

```
Switch my team control room to the new quarter: download https://github.com/manalbassa/team-control-room, read SETUP.md from your copy, and follow its section "Each new quarter".
```

## What is in this repository

| File | What it is |
|---|---|
| README.md | This page. |
| SETUP.md | The step-by-step guide Claude follows. |
| CLAUDE.md | Tells Claude to read SETUP.md first. |
| appsscript.json, Code.gs, Index.html, Styles.html, App.html | The Google Apps Script project: the page and the morning update. |
| SHA256SUMS.txt | Fingerprints of those five files, to check nothing changed on the way. |
| editor-helper.js | Small scripts Claude runs in the browser during setup. |
| start-page-template.html | The page Claude fills in and opens for you at the end. |
| docs/ | The website: the setup guide and how it was made. |

There is no company data in this repository. The team's names, targets, forecasts and the Salesforce query come from the private details file, which stays in your Google Drive. The pictures use made-up people and numbers.

## Privacy

- The page is private ("Only myself") and runs as you.
- Google's read permission covers your mail, but the script only opens the messages that match its search for the morning table, and it cannot send, delete or change any mail. When the first good email comes from a Salesforce address, the script reads only mail from that address from then on.
- It writes only to its own Google Sheet, and reads the team's weekly plan sheet when one is set.
- Google asks you to allow: your spreadsheets, reading your email, running on a schedule, and your email address (to check who opens the page).

Author: Manal Rizq.
