# BuildOS usage study: Nov 4 to Dec 4, 2026

The first full month with BuilderTrend switched off. The question: what are people actually doing in BuildOS, and where are they struggling?

## What we looked at

- **App sessions.** Phones stay logged in, so "last sign-in" doesn't tell us much. Instead we counted the days each person's app was open and checking in with the server.
- **Shifts.** 105 crew shifts: who clocked in, which ones were typed in or fixed by hand, overlaps, GPS, and approvals.
- **Daily logs.** 91 logs and 214 photos, checked against the days crew actually clocked in at each job.
- **Schedule and To-Dos.** What came due during the month and whether anyone marked it done.
- **Notifications.** 1,132 sent, and whether anyone read them.
- **Leads, estimates, team chat, and Fixer** (in-app conversations and estimating requests).
- **Server error logs** for the last week, which only covers a few minutes of normal traffic per lookup.

## Who's using it

Approximate days the app was open, out of 31:

| Person | Days | What they mostly do |
|---|---|---|
| Lisa | 31 | Team chat, a few daily logs, lead notes |
| August | 29 | Leads, estimates, schedule setup, daily logs, chat |
| Chad | 22 | Clocks in every workday, most photo logs (30) |
| Evelyn | 20 | Types in Xander's shifts, a few lead notes. Not in team chat |
| Kevin | 18 | Clocks in every workday, photo logs (16) |
| Cane | 17 | Clocks in every workday, photo logs (10) |
| Xander | 10 | Clocks in himself only some days (see item 6) |
| Jason | about 7 | Started Nov 26. Since then he writes the most office logs (18) and is the heaviest chat user |

- **Crew time clock works.** Kevin, Cane and Chad clock in on basically every workday and nobody left a shift open.
- **Fixer inside the app has gone quiet.** There have been no in-app Fixer conversations since Oct 29, and the last estimating request was Nov 6. Fixer in team chat started Nov 30 and has made 10 changes so far, all applied.
- **Never used this month:** To-Dos (zero, ever), change orders, and purchase orders.

## Friction list (worst first)

1. **"Missing daily log" alerts are noise, so people ignore every alert.**
   - Evidence: 1,118 alerts in 30 days and 79% were never opened. Evelyn has 513 and has opened none. 13 of the 26 "active" jobs had no crew time all month, yet still sent an alert every day.
   - Fix: only alert for a job someone actually clocked into that day, send one end-of-day summary instead of one alert per job, and close out the stale "active" jobs.

2. **The schedule never gets checked off.**
   - Evidence: 126 schedule items came due on active jobs this month and 2 were marked done. Active jobs now carry 331 overdue open items (Lattire 52, Wood 49, Logan 44).
   - Fix: decide whether the schedule is a plan or a checklist. If it's a checklist, give crew a one-tap "done" on their job screen. If it's a plan, stop showing past items as overdue. Hide To-Dos until someone needs them.

3. **Crew logs are photos with no words, and some workdays get no log at all.**
   - Evidence: 40 of 56 crew logs have no written notes. Nobody filled in "delays" or "manpower" on any of the 91 logs. Jobs with crew time got a log on 33 of 51 days (Chenault Fire: 7 of 14).
   - Fix: at clock-out, ask "what got done today?" with a voice-to-text button, tied to that job. Remove the fields nobody fills in.

4. **Photo uploads look unreliable, so people send them again.**
   - Evidence: On Nov 25 Chad sent the same 10 Chenault photos three times in about 90 minutes. That's 27 duplicate photo copies this month. On Nov 6 Kevin made 5 separate Kehoe logs in 20 minutes, one photo each.
   - Fix: show a clear "saved ✓" with an upload progress bar, add photos to today's log instead of starting a new one, and skip files that are already uploaded.

5. **Switching jobs mid-day takes a lot of taps.**
   - Evidence: Chad logged 54 separate shifts (Kevin 24, Cane 22), with up to 8 job switches in one day (Nov 13). Some of those shifts lasted under 10 minutes.
   - Fix: put his last few jobs at the top of the switcher as one-tap buttons, or let him clock in once and split the day across jobs at clock-out.

6. **Shifts are being entered and fixed by hand.**
   - Evidence: Evelyn typed in 3 of Xander's 5 shifts after the fact, with round times like 7:00 to 1:00. On Nov 10 Chad backdated a clock-in to 5:30 a.m. at 7:02, which overlaps another shift and counts about 1 hour twice. Kevin's Nov 12 shift was split by hand that evening.
   - Fix: block or warn on overlapping shifts. Ask Xander why he isn't clocking in (phone? forgetting?).

7. **Nobody approves shifts.**
   - Evidence: 0 of 105 shifts are approved. Every one is still "pending".
   - Fix: if payroll goes out without approval anyway, remove the step. If approval matters, add one weekly "approve all" button for Evelyn.

8. **GPS on clock-in mostly doesn't work.**
   - Evidence: only 19 of 105 shifts (18%) recorded a location. Chad's phone blocked location on 37 shifts and never allowed it.
   - Fix: spend 5 minutes with Chad turning on location for the app, or decide GPS isn't needed and stop asking.

9. **Crew can clock into old or closed jobs.**
   - Evidence: shifts went to "Rullman" (closed, from 2021) instead of "Rullman Townhouse", to "Epure" (closed), and 3 to "Popen" (still a presale).
   - Fix: the time-clock job picker should only list active jobs.

10. **New website leads sit untouched in BuildOS.**
    - Evidence: Kilby (Nov 20) and Schleicher (Nov 30) are still "new" with nothing logged. No lead has ever been assigned to anyone, and the new-lead alerts went unread. They may have been called from someone's phone, but BuildOS can't tell.
    - Fix: assign every lead to someone when it arrives, text that person, and flag any lead with no activity after 2 days.

## What we can't see yet

- **Which pages people open.** BuildOS has no page tracking, so "pages nobody opens" can't be answered. The server logs show only a few minutes per lookup and don't say who made a request.
  - Cheapest fix: turn on Vercel Web Analytics (free, a few lines of code). It counts page visits but not who made them.
  - To see visits per person, add a small "page visits" table that records the user and page on each screen load. That's about an hour of work.
- **Fixer by text message.** Those conversations live on Fixer's own server, not in BuildOS. They need to be pulled separately.
- **Anything done outside the app,** such as phone calls to leads or texts to crew.
- **Failed uploads.** We only see photos that made it. If an upload failed and the person gave up, it leaves no trace. Item 4 suggests this happens.
- **Real time spent.** "Days the app was open" is a rough count, not minutes of use.
