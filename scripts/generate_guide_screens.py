#!/usr/bin/env python3
"""Generate the curated 1200x750 screenshots used on the Pure Focus guide pages.

Two kinds of captures:
  * real app UI, driven with Playwright after seeding a small demo state;
  * polished, self-contained recreations of external calendar UIs (Canvas,
    Google Calendar, Blackbaud, Apple Calendar, Outlook) and one diagram.

Every PNG is written at exactly 1200 x 750 so it matches the `width` and
`height` attributes in the guide pages and the 8/5 CSS aspect ratio.

Usage:
    python3 scripts/generate_guide_screens.py [--mocks] [--app] [--verify]
"""

from __future__ import annotations

import argparse
import io
import json
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "screens"
EXE = (
    Path.home()
    / "Library/Caches/ms-playwright/chromium_headless_shell-1255"
    / "chrome-headless-shell-mac-arm64/chrome-headless-shell"
)
BASE = "http://127.0.0.1:8765"
SIZE = (1200, 750)


# --------------------------------------------------------------------------- #
# Shared CSS for the standalone mock pages
# --------------------------------------------------------------------------- #

MOCK_CSS = """
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; width: 1200px; height: 750px; overflow: hidden; }
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  color: #1b2430; background: #f5f7fa; -webkit-font-smoothing: antialiased;
}
button { font: inherit; }
.mock { position: relative; width: 1200px; height: 750px; overflow: hidden; }
.card { background: #fff; border: 1px solid #e3e8ef; border-radius: 12px; box-shadow: 0 8px 26px rgba(20,30,55,.07); }
.pill { display: inline-block; padding: 4px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: .02em; }
.soft { color: #5b6878; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.label { font-size: 11px; text-transform: uppercase; letter-spacing: .1em; font-weight: 800; color: #7a8798; }
"""


def mock_page(title: str, body: str, extra_css: str = "") -> str:
    return (
        "<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'>"
        f"<title>{title}</title><style>{MOCK_CSS}\n{extra_css}\n</style></head>"
        f"<body><div class='mock'>{body}</div></body></html>"
    )


# --------------------------------------------------------------------------- #
# External UI recreations
# --------------------------------------------------------------------------- #

CANVAS = mock_page(
    "Canvas Calendar",
    """
<div class="rail">
  <div class="rail-logo">c</div>
  <div class="rail-item on">◫<small>Calendar</small></div>
  <div class="rail-item">▤<small>Courses</small></div>
  <div class="rail-item">☰<small>Inbox</small></div>
  <div class="rail-item">◉<small>Account</small></div>
</div>
<div class="top"><span class="crumb">Biology 101 · Fall 2026</span><span class="top-right">Help &nbsp; · &nbsp; Henry D.</span></div>
<div class="content">
  <div class="page-head"><div><div class="label">Science department</div><h1>Calendar</h1></div>
    <div class="month-nav">‹ &nbsp; November 2026 &nbsp; ›</div></div>
  <div class="calendar card">
    <div class="dow"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>
    <div class="grid">
      <div class="cell dim">26</div><div class="cell dim">27</div><div class="cell dim">28</div><div class="cell dim">29</div><div class="cell dim">30</div><div class="cell dim">31</div><div class="cell dim">1</div>
      <div class="cell">2</div><div class="cell">3</div><div class="cell">4</div><div class="cell">5</div><div class="cell">6</div><div class="cell">7</div><div class="cell">8</div>
      <div class="cell">9</div><div class="cell">10</div><div class="cell">11</div><div class="cell">12</div><div class="cell">13</div><div class="cell">14</div><div class="cell">15</div>
      <div class="cell">16</div><div class="cell">17</div><div class="cell">18</div><div class="cell">19<div class="ev blue">Problem set 3 due</div></div><div class="cell">20</div><div class="cell">21</div><div class="cell">22</div>
      <div class="cell">23</div><div class="cell">24<div class="ev green">Lab report</div></div><div class="cell">25</div><div class="cell today">26<div class="ev purple">Quiz 4</div><div class="ev blue">Reading</div></div><div class="cell">27</div><div class="cell">28</div><div class="cell">29</div>
      <div class="cell">30</div><div class="cell">1</div><div class="cell">2</div><div class="cell">3</div><div class="cell">4</div><div class="cell">5</div><div class="cell">6</div>
    </div>
  </div>
</div>
<div class="side">
  <div class="label">Your calendars</div>
  <label class="ck"><input type="checkbox" checked> Biology 101</label>
  <label class="ck"><input type="checkbox" checked> Chemistry</label>
  <label class="ck"><input type="checkbox"> Personal</label>
  <div class="feed">
    <div class="label">Subscribe</div>
    <p>Keep this calendar in sync with your other apps.</p>
    <button class="feed-btn">Calendar Feed</button>
    <div class="feed-note">Copy the feed link, then paste it into Pure Focus.</div>
  </div>
  <div class="tip"><b>Next step</b><br>Open <i>Add a calendar</i> in Pure Focus and paste the link.</div>
</div>
""",
    """
.rail { position:absolute; inset:0 auto 0 0; width:74px; background:#0b2545; color:#c9d9ef; padding-top:20px; text-align:center; }
.rail-logo { width:38px; height:38px; margin:0 auto 30px; border-radius:10px; background:#fff; color:#0b2545; font-weight:900; font-size:24px; line-height:38px; }
.rail-item { font-size:21px; padding:15px 0 10px; opacity:.65; }
.rail-item.on { background:#17406e; opacity:1; box-shadow:inset 3px 0 #4d9bff; }
.rail-item small { display:block; font-size:9px; margin-top:5px; }
.top { position:absolute; left:74px; right:0; top:0; height:58px; background:#fff; border-bottom:1px solid #e6eaf0; display:flex; align-items:center; justify-content:space-between; padding:0 26px; font-size:13px; color:#466; }
.crumb { font-weight:700; color:#2b3b52; }
.content { position:absolute; left:98px; top:82px; width:772px; }
.page-head { display:flex; align-items:flex-end; justify-content:space-between; margin-bottom:16px; }
h1 { margin:4px 0 0; font-size:29px; letter-spacing:-.02em; }
.month-nav { font-size:14px; font-weight:700; color:#39506b; }
.calendar { overflow:hidden; }
.dow, .grid { display:grid; grid-template-columns:repeat(7,1fr); }
.dow { background:#f7f9fc; border-bottom:1px solid #e3e8ef; font-size:10px; font-weight:800; color:#73839a; text-transform:uppercase; letter-spacing:.08em; }
.dow span { padding:11px 8px; }
.cell { height:92px; border-right:1px solid #e9edf3; border-bottom:1px solid #e9edf3; padding:7px 6px; font-size:12px; color:#5d6c80; }
.cell:nth-child(7n) { border-right:0; }
.cell.dim { color:#b7c1ce; background:#fbfcfe; }
.cell.today { background:#f0f7ff; color:#0b2545; font-weight:800; }
.ev { margin-top:4px; padding:3px 5px; border-radius:4px; font-size:9px; color:#fff; font-weight:700; white-space:nowrap; overflow:hidden; }
.ev.blue { background:#2b7cdb; } .ev.green { background:#2e9e73; } .ev.purple { background:#8a5cd6; }
.side { position:absolute; right:26px; top:82px; width:278px; font-size:12px; }
.ck { display:block; margin:9px 0; color:#35465d; }
.feed { margin-top:24px; padding:18px; border-radius:12px; background:#fff; border:1px solid #e3e8ef; box-shadow:0 8px 26px rgba(20,30,55,.07); }
.feed p { color:#6a788b; line-height:1.5; margin:9px 0 15px; }
.feed-btn { width:100%; padding:11px; border:0; border-radius:7px; background:#2b7cdb; color:#fff; font-weight:800; font-size:13px; }
.feed-note { margin-top:11px; font-size:10px; color:#8492a3; line-height:1.5; }
.tip { margin-top:18px; padding:16px 18px; border-radius:12px; background:#eaf3ff; color:#1c4d86; line-height:1.6; font-size:11px; }
""",
)

GOOGLE_EVENT = mock_page(
    "Google Calendar event",
    """
<div class="ghead">
  <div class="glogo"><span class="g">G</span><span class="cal">Calendar</span></div>
  <div class="gsearch">Search</div>
  <div class="gavatar">H</div>
</div>
<div class="gbar"><b>November 2026</b><span class="gspacer"></span><span>Today</span><span>‹ &nbsp; ›</span><span class="gview">Week ▾</span></div>
<div class="gweek">
  <div class="ghour">9 AM</div><div class="ghour">10 AM</div><div class="ghour">11 AM</div><div class="ghour">12 PM</div>
  <div class="gline l1"></div><div class="gline l2"></div><div class="gline l3"></div>
  <div class="gblock b1">Study</div><div class="gblock b2">Team sync</div>
</div>
<div class="gday">MON 26<br><b>26</b></div>
<div class="popup card">
  <div class="pop-top"><span class="pop-dot"></span><button class="x">×</button><button class="more">⋮</button></div>
  <h1>PUREFOCUS: Study for chem test</h1>
  <div class="when">Monday, November 26 · 10:00 – 11:00 AM</div>
  <div class="meta">◷ &nbsp;Repeats weekly</div>
  <div class="meta">◉ &nbsp;Study · Library</div>
  <div class="rule"></div>
  <div class="desc">
    <div class="label">Description</div>
    <p>Type: Study<br>Location: Library</p>
    <p class="quiet">Pure Focus turns this time block into a task with a Pomodoro estimate.</p>
  </div>
  <div class="pop-foot"><span class="pill green">Imported as a task</span><span class="soft">Added to Today's Tasks</span></div>
</div>
<div class="hint">A <b>PUREFOCUS:</b> title prefix tells Pure Focus which events become tasks.</div>
""",
    """
.ghead { height:60px; background:#fff; border-bottom:1px solid #e6e8eb; display:flex; align-items:center; padding:0 24px; gap:26px; }
.glogo { display:flex; align-items:center; gap:9px; font-size:20px; color:#5f6368; }
.glogo .g { font-weight:900; font-size:26px; color:#4285f4; }
.gsearch { width:330px; height:34px; border-radius:7px; background:#f1f3f4; color:#9aa0a6; font-size:13px; padding:9px 14px; }
.gavatar { margin-left:auto; width:32px; height:32px; border-radius:50%; background:#7b1fa2; color:#fff; text-align:center; line-height:32px; font-weight:700; }
.gbar { height:52px; display:flex; align-items:center; gap:22px; padding:0 26px; font-size:13px; color:#5f6368; background:#fff; }
.gbar b { font-size:18px; color:#202124; font-weight:500; }
.gspacer { flex:1; }
.gview { padding:6px 12px; border:1px solid #dadce0; border-radius:6px; }
.gweek { position:absolute; left:0; right:0; top:112px; bottom:0; background:#fff; }
.ghour { position:absolute; left:20px; font-size:10px; color:#9aa0a6; }
.ghour:nth-of-type(1){top:20px}.ghour:nth-of-type(2){top:120px}.ghour:nth-of-type(3){top:220px}.ghour:nth-of-type(4){top:320px}
.gline { position:absolute; left:70px; right:0; border-top:1px solid #eef0f2; }
.l1{top:24px}.l2{top:124px}.l3{top:224px}
.gblock { position:absolute; left:330px; width:180px; padding:9px 12px; border-radius:6px; font-size:12px; font-weight:700; color:#174ea6; background:#d3e3fd; border-left:4px solid #1a73e8; }
.b1{top:118px}.b2{top:220px; left:540px; color:#137333; background:#ceead6; border-color:#188038;}
.gday { position:absolute; left:330px; top:80px; color:#5f6368; font-size:11px; text-align:center; line-height:1.8; }
.gday b { color:#202124; font-size:22px; }
.popup { position:absolute; left:380px; top:112px; width:430px; padding:20px 24px 18px; box-shadow:0 14px 50px rgba(32,33,36,.28); }
.pop-top { display:flex; align-items:center; gap:8px; color:#5f6368; }
.pop-dot { width:11px; height:11px; border-radius:50%; background:#1a73e8; }
.x, .more { border:0; background:none; font-size:20px; color:#5f6368; cursor:default; }
.more { margin-left:4px; }
.popup h1 { font-size:21px; margin:11px 0 8px; font-weight:500; color:#202124; }
.when, .meta { font-size:12px; color:#3c4043; margin:5px 0; }
.meta { color:#5f6368; }
.rule { border-top:1px solid #eceff1; margin:16px 0 13px; }
.desc p { margin:7px 0 0; font-size:12px; line-height:1.6; color:#3c4043; }
.desc .quiet { color:#80868b; font-size:11px; margin-top:9px; }
.pop-foot { margin-top:17px; padding-top:13px; border-top:1px solid #eceff1; display:flex; align-items:center; gap:10px; font-size:11px; }
.pill.green { background:#e6f4ea; color:#137333; }
.hint { position:absolute; right:26px; bottom:24px; padding:13px 18px; background:#e8f0fe; color:#174ea6; border-radius:10px; font-size:12px; }
""",
)

SOURCES_DIAGRAM = mock_page(
    "Calendar sources feed one task list",
    """
<h1>One task list, many calendars</h1>
<p class="sub">Pure Focus pulls events in as tasks. Your calendars stay exactly where they are.</p>
<div class="sources">
  <div class="src card"><span class="dot canvas">C</span><b>Canvas</b><small>Course assignments</small></div>
  <div class="src card"><span class="dot google">G</span><b>Google Calendar</b><small>PUREFOCUS blocks</small></div>
  <div class="src card"><span class="dot outlook">O</span><b>Outlook</b><small>Published ICS feed</small></div>
  <div class="src card"><span class="dot apple">A</span><b>Apple Calendar</b><small>Public calendar link</small></div>
</div>
<div class="arrows"><span>↓</span><span>↓</span><span>↓</span><span>↓</span></div>
<div class="sink card">
  <div class="sink-head"><span class="pf">◉</span><div><b>Pure Focus · Today's Tasks</b><small>One place to plan your pomodoros</small></div><span class="pill pfill">Synced</span></div>
  <div class="rows">
    <div><span class="tag canvas">Canvas</span><span>Biology problem set</span><b>3 🍅</b></div>
    <div><span class="tag google">Google</span><span>Study for chem test</span><b>2 🍅</b></div>
    <div><span class="tag outlook">Outlook</span><span>Revision block</span><b>2 🍅</b></div>
    <div><span class="tag apple">Apple</span><span>Physics reading</span><b>1 🍅</b></div>
  </div>
</div>
<div class="foot">Events remain in their original calendar · Pure Focus keeps a separate, editable task list</div>
""",
    """
body { background:linear-gradient(160deg,#f3f6ff,#eef7f7); }
h1 { margin:44px 0 6px; text-align:center; font-size:32px; letter-spacing:-.02em; color:#16213a; }
.sub { text-align:center; color:#64718a; font-size:14px; margin:0 0 28px; }
.sources { display:grid; grid-template-columns:repeat(4,1fr); gap:18px; width:960px; margin:0 auto; }
.src { padding:19px 18px; display:grid; grid-template-columns:40px 1fr; column-gap:12px; align-items:center; }
.src .dot { grid-row:span 2; width:38px; height:38px; border-radius:11px; color:#fff; font-weight:900; display:grid; place-items:center; font-size:18px; }
.dot.canvas{background:#2b7cdb}.dot.google{background:#1a73e8}.dot.outlook{background:#0f6cbd}.dot.apple{background:#52546b}
.src b { font-size:14px; }
.src small { color:#7c889c; font-size:11px; margin-top:3px; }
.arrows { display:grid; grid-template-columns:repeat(4,1fr); gap:18px; width:960px; margin:9px auto; text-align:center; color:#7c92b5; font-size:21px; }
.sink { width:960px; margin:0 auto; padding:20px 24px 16px; }
.sink-head { display:flex; align-items:center; gap:12px; padding-bottom:14px; border-bottom:1px solid #e8ecf3; }
.pf { width:38px; height:38px; border-radius:10px; background:#4c46e8; color:#fff; display:grid; place-items:center; font-size:19px; }
.sink-head b { font-size:15px; display:block; }
.sink-head small { color:#7c889c; font-size:11px; }
.pill.pfill { margin-left:auto; background:#e7f7ef; color:#177a53; }
.rows > div { display:grid; grid-template-columns:74px 1fr 58px; align-items:center; padding:9px 0; font-size:13px; color:#33405a; border-bottom:1px solid #f0f2f6; }
.rows > div:last-child { border-bottom:0; }
.rows b { text-align:right; color:#4c46e8; font-size:12px; }
.tag { font-size:10px; font-weight:800; padding:4px 8px; border-radius:999px; text-align:center; }
.tag.canvas{background:#e5f0ff;color:#1b5ba8}.tag.google{background:#e8f0fe;color:#1967d2}.tag.outlook{background:#e4f1fb;color:#0f6cbd}.tag.apple{background:#ececf1;color:#4b4d63}
.foot { text-align:center; margin-top:18px; font-size:11px; color:#8793a7; }
""",
)

BLACKBAUD = mock_page(
    "Blackbaud calendar feed",
    """
<div class="bb-top"><span class="bb-logo">blackbaud <b>myschoolapp</b></span><span class="bb-school">Northside High School</span><span class="bb-user">Henry D. ⌄</span></div>
<div class="bb-tabs"><span class="on">Home</span><span class="on">Calendar</span><span>Directory</span><span>Grades</span><span>Attendance</span></div>
<div class="bb-body">
  <div class="bb-head"><div><div class="label">Northside High School</div><h1>Calendar</h1></div><div class="bb-nav">‹ &nbsp; November 2026 &nbsp; ›</div></div>
  <div class="bb-grid card">
    <div class="bb-dow"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>
    <div class="bb-cells">
      <div>26</div><div>27</div><div>28</div><div>29</div><div>30</div><div>31</div><div>1</div>
      <div>2</div><div>3</div><div>4</div><div>5</div><div>6</div><div>7</div><div>8</div>
      <div>9</div><div>10</div><div>11</div><div>12</div><div>13</div><div>14</div><div>15</div>
      <div>16</div><div>17</div><div>18</div><div>19<div class="bEv">Physics test</div></div><div>20</div><div>21</div><div>22</div>
      <div>23</div><div>24</div><div>25</div><div class="today">26<div class="bEv">Essay due</div></div><div>27</div><div>28</div><div>29</div>
      <div>30</div><div>1</div><div>2</div><div>3</div><div>4</div><div>5</div><div>6</div>
    </div>
  </div>
</div>
<div class="bb-callout"><b>Looking for the feed?</b><br>The calendar feed icon sits at the top right of the Calendar page. Copy its link and paste it into Pure Focus.</div>
""",
    """
.bb-top { height:58px; background:#123b63; color:#fff; display:flex; align-items:center; padding:0 26px; font-size:13px; }
.bb-logo { font-size:17px; letter-spacing:-.01em; } .bb-logo b { font-weight:500; opacity:.85; }
.bb-school { margin-left:44px; opacity:.85; } .bb-user { margin-left:auto; opacity:.9; }
.bb-tabs { height:42px; background:#fff; border-bottom:1px solid #e2e7ee; display:flex; align-items:center; gap:30px; padding:0 26px; font-size:12px; color:#6a788b; position:relative; }
.bb-tabs .on { color:#123b63; font-weight:800; height:42px; display:flex; align-items:center; border-bottom:3px solid #1b7fc4; }
.feed-icon { position:absolute; right:26px; top:6px; width:30px; height:30px; border:1px solid #d7e0eb; border-radius:6px; background:#f6f9fc; color:#1b7fc4; font-size:17px; line-height:28px; text-align:center; }
.bb-body { position:absolute; left:26px; top:126px; width:830px; }
.bb-head { display:flex; align-items:flex-end; justify-content:space-between; margin-bottom:14px; }
.bb-head h1 { margin:3px 0 0; font-size:27px; }
.bb-nav { font-size:13px; font-weight:700; color:#34506e; }
.bb-grid { overflow:hidden; }
.bb-dow, .bb-cells { display:grid; grid-template-columns:repeat(7,1fr); }
.bb-dow { background:#f3f7fa; font-size:10px; font-weight:800; color:#71849a; letter-spacing:.08em; text-transform:uppercase; }
.bb-dow span { padding:10px 7px; }
.bb-cells > div { height:88px; border-right:1px solid #e9eef3; border-bottom:1px solid #e9eef3; padding:7px; font-size:12px; color:#5c6d80; }
.bb-cells > div:nth-child(7n) { border-right:0; }
.bb-cells .today { background:#edf7ff; color:#0f4c81; font-weight:800; }
.bEv { margin-top:4px; font-size:9px; background:#1b7fc4; color:#fff; padding:3px 5px; border-radius:4px; font-weight:700; }
.bb-callout { position:absolute; right:26px; top:126px; width:278px; padding:18px; border-radius:12px; background:#eaf4fb; color:#174e75; font-size:12px; line-height:1.7; }
""",
)
# Inject the feed icon into the top-right of the tab bar.
BLACKBAUD = BLACKBAUD.replace(
    '<div class="bb-tabs">',
    '<div class="bb-tabs"><span class="feed-icon" title="Calendar feed">▦</span>',
)

APPLE = mock_page(
    "Apple Calendar public link",
    """
<div class="menubar"> &nbsp; Calendar &nbsp; File &nbsp; Edit &nbsp; View &nbsp; Window &nbsp; Help <span class="mb-right">Mon 26 Nov &nbsp; 9:41 AM</span></div>
<div class="win">
  <div class="titlebar"><span class="lights"><i></i><i></i><i></i></span><b>Calendar</b></div>
  <div class="winbody">
    <div class="sidebar">
      <div class="label">Calendars</div>
      <label><input type="checkbox" checked><span class="sw blue"></span>Home</label>
      <label><input type="checkbox" checked><span class="sw red"></span>School</label>
      <label><input type="checkbox" checked><span class="sw purple"></span>Study blocks</label>
      <div class="label gap">Shared</div>
      <div class="shared">Physics 101 <span class="globe">◎</span></div>
    </div>
    <div class="pane">
      <div class="pane-head"><span class="label">Calendar settings</span><h1>Physics 101</h1></div>
      <div class="row"><span>Public calendar</span><span class="switch on"><i></i></span></div>
      <p class="note">Anyone with the link can view this calendar.</p>
      <div class="label gap2">Public link</div>
      <div class="linkbox"><span class="mono">webcal://p123-calendars.icloud.com/published/2/MTIzNDU2Nzg5MGFiY2RlZg</span><button>Copy</button></div>
      <div class="hintbox"><b>Use it in Pure Focus</b><br>Paste this link into <i>Add a calendar</i> to bring the events into your task list.</div>
    </div>
  </div>
</div>
""",
    """
body { background:#dfe4ec; }
.menubar { height:26px; background:rgba(255,255,255,.82); backdrop-filter:blur(8px); border-bottom:1px solid #c9d0da; font-size:11px; padding:0 22px; line-height:26px; color:#303645; }
.mb-right { float:right; font-weight:600; }
.win { position:absolute; left:120px; top:52px; width:960px; height:648px; background:#fff; border-radius:12px; overflow:hidden; box-shadow:0 22px 60px rgba(20,30,55,.22); }
.titlebar { height:44px; background:#f6f7f9; border-bottom:1px solid #dfe3e9; text-align:center; line-height:44px; font-size:12px; color:#4b5260; position:relative; }
.lights { position:absolute; left:15px; top:16px; display:flex; gap:7px; }
.lights i { width:11px; height:11px; border-radius:50%; background:#ff5f57; }
.lights i:nth-child(2){background:#febc2e}.lights i:nth-child(3){background:#28c840}
.winbody { display:flex; height:604px; }
.sidebar { width:238px; background:#f4f6f9; border-right:1px solid #dfe4ea; padding:20px 16px; font-size:12px; color:#3d4656; }
.sidebar label { display:flex; align-items:center; gap:8px; margin:13px 0; }
.sw { width:9px; height:9px; border-radius:2px; } .sw.blue{background:#3b82f6}.sw.red{background:#ef4444}.sw.purple{background:#8b5cf6}
.gap { margin-top:28px; } .shared { margin-top:12px; display:flex; justify-content:space-between; }
.globe { color:#6b7280; }
.pane { flex:1; padding:30px 38px; }
.pane-head h1 { margin:5px 0 24px; font-size:25px; }
.row { display:flex; align-items:center; justify-content:space-between; padding:15px 0; border-top:1px solid #e8ebf0; border-bottom:1px solid #e8ebf0; font-size:14px; font-weight:600; }
.switch { width:42px; height:24px; border-radius:999px; background:#c8cdd6; padding:3px; }
.switch.on { background:#34c759; } .switch i { display:block; width:18px; height:18px; border-radius:50%; background:#fff; margin-left:18px; box-shadow:0 1px 3px rgba(0,0,0,.2); }
.note { color:#7b8494; font-size:11px; margin:8px 0 0; }
.gap2 { margin-top:28px; }
.linkbox { display:flex; gap:8px; align-items:center; margin-top:8px; }
.linkbox span { flex:1; border:1px solid #d9dee6; border-radius:7px; padding:11px 12px; font-size:10px; color:#3c4759; background:#fbfcfe; overflow:hidden; white-space:nowrap; }
.linkbox button { border:1px solid #c9d0da; background:#fff; border-radius:7px; padding:10px 15px; font-size:12px; font-weight:700; color:#2d3748; }
.hintbox { margin-top:26px; padding:15px 18px; border-radius:10px; background:#eef3ff; color:#2a4d86; font-size:12px; line-height:1.65; }
""",
)

OUTLOOK = mock_page(
    "Outlook publish a calendar",
    """
<div class="o-top"><span class="o-grid">⋮⋮</span><span class="o-logo">Outlook</span><span class="o-search">Search mail and calendar</span><span class="o-avatar">H</span></div>
<div class="o-shell">
  <div class="o-nav"><div class="o-nav-item">✉ Mail</div><div class="o-nav-item on">▦ Calendar</div><div class="o-nav-item">◉ People</div><div class="o-nav-sep"></div><div class="o-nav-item">⚙ Settings</div></div>
  <div class="o-main">
    <div class="o-crumb">Settings &nbsp;›&nbsp; Calendar &nbsp;›&nbsp; Shared calendars</div>
    <h1>Shared calendars</h1>
    <p class="o-lead">Publish a calendar to create a link you can share or subscribe to from another app.</p>
    <div class="o-card">
      <div class="o-card-head">Publish a calendar</div>
      <div class="o-form">
        <div class="o-field"><label>Publish a calendar</label><div class="o-select">Physics 101 <span>▾</span></div></div>
        <div class="o-field"><label>Can view</label><div class="o-select">Anyone with the link <span>▾</span></div></div>
        <button class="o-publish">Publish</button>
      </div>
      <div class="o-rule"></div>
      <div class="o-card-head small">Published links</div>
      <div class="o-field"><label>ICS calendar link</label>
        <div class="o-link"><span class="mono">https://outlook.office365.com/owa/calendar/Physics101@school.edu/reachcalendar.ics</span><button>Copy link</button></div>
      </div>
      <p class="o-note">Paste this ICS link into <b>Add a calendar</b> in Pure Focus to import the events as tasks.</p>
    </div>
  </div>
</div>
""",
    """
.o-top { height:50px; background:#0f6cbd; color:#fff; display:flex; align-items:center; gap:18px; padding:0 22px; font-size:13px; }
.o-grid { font-size:14px; } .o-logo { font-weight:700; font-size:16px; }
.o-search { margin-left:30px; width:360px; background:rgba(255,255,255,.18); border-radius:5px; padding:8px 14px; color:#e5f1fb; font-size:12px; }
.o-avatar { margin-left:auto; width:29px; height:29px; border-radius:50%; background:#7b3fa1; text-align:center; line-height:29px; font-weight:700; }
.o-shell { display:flex; height:700px; }
.o-nav { width:210px; background:#f3f6f9; border-right:1px solid #dde4ec; padding:22px 12px; font-size:12px; color:#3b4a5c; }
.o-nav-item { padding:12px 14px; border-radius:6px; margin-bottom:4px; }
.o-nav-item.on { background:#dcebf8; color:#0f5fa8; font-weight:800; }
.o-nav-sep { border-top:1px solid #dde4ec; margin:14px 8px; }
.o-main { flex:1; padding:26px 40px; }
.o-crumb { font-size:11px; color:#6b7787; margin-bottom:12px; }
h1 { font-size:25px; margin:0 0 7px; color:#201f1e; }
.o-lead { color:#605e5c; font-size:12px; margin:0 0 22px; }
.o-card { max-width:800px; background:#fff; border:1px solid #e1e6ec; border-radius:8px; padding:22px 26px; box-shadow:0 6px 20px rgba(20,30,55,.05); }
.o-card-head { font-size:15px; font-weight:800; color:#201f1e; margin-bottom:18px; }
.o-card-head.small { font-size:13px; margin-bottom:12px; }
.o-form { display:grid; grid-template-columns:1fr 1fr auto; gap:18px; align-items:end; }
.o-field label { display:block; font-size:11px; font-weight:700; color:#605e5c; margin-bottom:7px; }
.o-select { border:1px solid #c9d2dc; border-radius:5px; padding:11px 12px; font-size:12px; display:flex; justify-content:space-between; color:#323130; background:#fff; }
.o-publish { border:0; border-radius:5px; background:#0f6cbd; color:#fff; padding:12px 20px; font-weight:800; font-size:12px; }
.o-rule { border-top:1px solid #edf0f3; margin:24px 0 18px; }
.o-link { display:flex; gap:8px; }
.o-link span { flex:1; border:1px solid #c9d2dc; border-radius:5px; padding:10px 11px; font-size:10px; color:#323130; overflow:hidden; white-space:nowrap; }
.o-link button { border:1px solid #c9d2dc; background:#fafbfc; border-radius:5px; padding:9px 13px; font-size:11px; font-weight:700; color:#323130; }
.o-note { margin:18px 0 0; font-size:11px; color:#6b7787; line-height:1.6; }
""",
)

MOCKS = {
    "canvas-calendar-feed-link": CANVAS,
    "google-calendar-event-with-prefix": GOOGLE_EVENT,
    "calendar-sources-one-task-list": SOURCES_DIAGRAM,
    "blackbaud-feed-icon": BLACKBAUD,
    "apple-calendar-public-link": APPLE,
    "outlook-publish-calendar": OUTLOOK,
}


# --------------------------------------------------------------------------- #
# Output helpers
# --------------------------------------------------------------------------- #

def save_png(page, name: str) -> None:
    """Screenshot the current page and optimise it to a 1200x750 PNG."""
    OUT.mkdir(parents=True, exist_ok=True)
    raw = page.screenshot(type="png")
    img = Image.open(io.BytesIO(raw))
    if img.size != SIZE:
        img = img.resize(SIZE, Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    (OUT / f"{name}.png").write_bytes(buf.getvalue())
    print(f"  {name}.png  {len(buf.getvalue()) // 1024} KB")


def generate_mocks(browser) -> None:
    print("External UI recreations:")
    ctx = browser.new_context(viewport={"width": SIZE[0], "height": SIZE[1]}, device_scale_factor=1)
    page = ctx.new_page()
    for name, html in MOCKS.items():
        page.set_content(html, wait_until="load")
        page.wait_for_timeout(120)
        save_png(page, name)
    ctx.close()


# --------------------------------------------------------------------------- #
# Real app captures
# --------------------------------------------------------------------------- #

APP_SEED = """() => {
  Store.resetAll();
  const task = (title, estimate, category, location, subs, source, course, done) => Store.addTask({
    title, estimate, category, location, completedPomodoros: done || 0,
    externalSource: source || null, course: course || null,
    subtasks: (subs || []).map((s, i) => ({ id: 'sub-' + i, title: s, isDone: i === 0 && !!done }))
  });
  task('Finish biology problem set', 3, 'Study', 'Library',
       ['Questions 1–4', 'Check the diagrams', 'Submit the assignment'], 'canvas', 'Biology 101', 1);
  task('Review lecture notes', 2, 'Study', 'Library', [], 'canvas', 'Biology 101', 0);
  task('PUREFOCUS: Study for chem test', 2, 'Study', 'Library',
       ['Chapter 4 summary', 'Practice problems'], 'google', 'Chemistry', 1);
  task('Draft essay outline', 4, 'Writing', 'Home', [], null, null, 0);
  task('Physics problem set', 3, 'Study', 'Home',
       ['Question 1 — forces', 'Question 2 — energy', 'Check units'], 'canvas', 'Physics 101', 0);
  task('Team sync', 1, 'Meeting', 'Library', [], 'outlook', null, 0);

  const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(9, 0, 0, 0); return d; };
  const tasks = Store.tasks();
  let k = 0;
  for (let back = 83; back >= 0; back -= 1) {
    const weekend = [0, 6].includes(day(back).getDay());
    const skip = back > 20 && (back + 3) % 11 === 0;      // a rest day, not a broken streak
    if (weekend || skip) continue;
    const count = back > 40 ? 2 : 3 + (back % 3 === 0 ? 1 : 0);
    for (let j = 0; j < count; j += 1) {
      const start = day(back); start.setHours(9 + j * 2, 0, 0, 0);
      const end = new Date(start.getTime() + 25 * 60000);
      Store.logSession({ start: start.toISOString(), end: end.toISOString(), mode: 'focus',
        task: tasks[k % tasks.length], minutes: 25, goalMinutes: 100, music: 'Lofi' });
    }
  }
  Store.setSetting('colorScheme', 'light');
  Store.setSetting('themeID', 'ember');
  Store.setSetting('focusMinutes', 25);
  try { localStorage.removeItem('purefocus.ui.sceneTone'); } catch (e) {}
  Settings.applyTheme();
  Store.flush();
  return { tasks: Store.tasks().length, sessions: Store.sessions().length };
}"""


FRIENDS_MOCK = """() => {
  const week = Cloud.currentWeek();
  Cloud.isConfigured = () => true;
  Cloud.isSignedIn = () => true;
  Cloud.profile = () => ({ lbOptIn: true, displayName: 'You', avatarHue: 214 });
  Cloud.currentWeek = () => week;
  Cloud.cachedBoard = () => ({ week, fetchedAt: Date.now(), rows: [
    { userId: 'maya',  displayName: 'Maya L.',  minutes: 340, lastWeekMinutes: 300, xp: 7820, avatarHue: 330 },
    { userId: 'sam',   displayName: 'Sam K.',   minutes: 285, lastWeekMinutes: 270, xp: 6410, avatarHue: 22  },
    { userId: 'priya', displayName: 'Priya R.', minutes: 235, lastWeekMinutes: 210, xp: 5240, avatarHue: 280 },
    { userId: 'me',    displayName: 'You',      minutes: 205, lastWeekMinutes: 165, xp: 4880, avatarHue: 214, isMe: true },
    { userId: 'leo',   displayName: 'Leo M.',   minutes: 170, lastWeekMinutes: 190, xp: 3920, avatarHue: 150 },
    { userId: 'ava',   displayName: 'Ava J.',   minutes: 125, lastWeekMinutes: 110, xp: 2870, avatarHue: 48  }
  ]});
  Friends.render();
}"""


def app_context(browser):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: print("  PAGEERROR", e))
    page.on("console", lambda m: print("  CONSOLE", m.text) if m.type == "error" else None)
    page.goto(f"{BASE}/app.html", wait_until="domcontentloaded")
    page.wait_for_timeout(2200)
    page.evaluate("AuthGate.hide()")
    page.wait_for_timeout(400)
    seeded = page.evaluate(APP_SEED)
    print("  seeded", seeded)
    return ctx, page


def show_view(page, view: str) -> None:
    page.evaluate(f"App.showView({json.dumps(view)})")
    page.wait_for_timeout(350)


def journey(page) -> None:
    show_view(page, "reports")
    page.eval_on_selector('#report-tab-switch .seg-btn[data-rtab="journey"]', "e => e.click()")
    page.wait_for_timeout(500)


def expect(page, label: str, expression: str, expected=True) -> None:
    """Assert the UI is in the state the screenshot is meant to document."""
    actual = page.evaluate(expression)
    if actual != expected:
        raise RuntimeError(f"{label}: expected {expected!r}, got {actual!r}")
    print(f"    ✓ {label}")


def capture(page, name: str, mode: str = "full", target: str | None = None) -> None:
    """Capture either the whole 1440x900 stage or a 960x600 region around a target."""
    if target:
        page.eval_on_selector(
            target,
            "e => e.scrollIntoView({block:'center', inline:'nearest', behavior:'instant'})",
        )
        page.wait_for_timeout(320)
    if mode == "full":
        image = page.screenshot(type="png")
    else:
        box = page.locator(target).bounding_box()
        if not box:
            raise RuntimeError(f"no bounding box for {target}")
        cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        x = max(0, min(1440 - 960, cx - 480))
        y = max(0, min(900 - 600, cy - 300))
        image = page.screenshot(type="png", clip={"x": x, "y": y, "width": 960, "height": 600})
    write_image(name, image)


def write_image(name: str, raw: bytes) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    img = Image.open(io.BytesIO(raw))
    if img.size != SIZE:
        img = img.resize(SIZE, Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    (OUT / f"{name}.png").write_bytes(buf.getvalue())
    print(f"  {name}.png  {len(buf.getvalue()) // 1024} KB")


def generate_app(browser) -> None:
    print("\nReal app UI captures:")
    ctx, page = app_context(browser)

    def tasks_view():
        show_view(page, "focus")
        page.wait_for_timeout(200)

    # Task-list views -------------------------------------------------------
    tasks_view()
    expect(page, "seeded task list", "document.querySelectorAll('#tasks-panel .task-row').length", 6)
    capture(page, "canvas-assignments-in-today")
    capture(page, "todays-tasks-after-canvas-import", "focus", "#tasks-panel")

    page.evaluate("Feeds.openAddSheet()")
    page.wait_for_timeout(450)
    page.eval_on_selector("#pfa-link", "e => { e.value = 'https://northside.instructure.com/feeds/calendars/user_8f3c.ics'; e.dispatchEvent(new Event('input', {bubbles:true})); }")
    page.wait_for_timeout(200)
    expect(page, "add-calendar link pasted", """(() => { const s = document.querySelector('.pfa-sheet');
      return !!s && s.dataset.page === 'home' && document.querySelector('#pfa-link').value.includes('instructure'); })()""")
    capture(page, "pure-focus-add-calendar")
    page.evaluate("Feeds.closeAddSheet()")

    tasks_view()
    capture(page, "calendar-sync-task-list")
    page.eval_on_selector(".tk-subs-toggle", "e => e.click()")
    page.wait_for_timeout(300)
    expect(page, "subtasks expanded", "document.querySelectorAll('#tasks-panel .tk-subs .subtask-row').length >= 3", True)
    capture(page, "assignment-with-subtasks", "focus", "#tasks-panel")
    page.eval_on_selector(".tk-subs-toggle", "e => e.click()")

    # Completing/deleting a calendar task removes it from Today; the source event stays.
    page.evaluate("""() => { const row = document.querySelector('#tasks-panel .task-row');
      window.__deletedId = row && row.dataset.id; }""")
    page.eval_on_selector(".tk-check", "e => e.click()")
    page.wait_for_timeout(350)
    expect(page, "completed task left Today", "document.querySelectorAll('#tasks-panel .task-row').length", 5)
    capture(page, "google-calendar-delete-behavior", "focus", "#tasks-panel")
    page.evaluate("() => { if (window.__deletedId) Store.toggleTaskDone(window.__deletedId); }")
    page.wait_for_timeout(250)

    # Task detail sheets ----------------------------------------------------
    page.evaluate("Tasks.openSheet(Store.tasks().find(t => t.title === 'Physics problem set'))")
    page.wait_for_timeout(450)
    expect(page, "physics sheet title", "document.querySelector('#edit-title').value", "Physics problem set")
    expect(page, "physics sheet subtasks", "document.querySelectorAll('#subtask-editor .subtask-edit-row').length", 3)
    capture(page, "school-assignment-with-subtasks", "full")
    page.evaluate("Tasks.closeSheet()")

    page.evaluate("Tasks.openSheet(Store.tasks().find(t => t.title === 'PUREFOCUS: Study for chem test'))")
    page.wait_for_timeout(450)
    expect(page, "time-block sheet title", "document.querySelector('#edit-title').value", "PUREFOCUS: Study for chem test")
    capture(page, "task-created-from-event", "full")
    page.evaluate("Tasks.closeSheet()")

    page.evaluate("Tasks.openSheet(Store.tasks().find(t => t.title === 'Finish biology problem set'))")
    page.wait_for_timeout(450)
    expect(page, "canvas sheet title", "document.querySelector('#edit-title').value", "Finish biology problem set")
    capture(page, "google-task-subtasks", "full")
    page.evaluate("Tasks.closeSheet()")

    # Calendar side of the import boundary ---------------------------------
    show_view(page, "calendar")
    page.wait_for_timeout(500)
    capture(page, "calendar-import-boundary")
    show_view(page, "focus")

    # Rewards / gamification ------------------------------------------------
    journey(page)
    expect(page, "journey hero visible", "!!document.querySelector('.pf-j-hero') && document.querySelector('.pf-j-hero').getBoundingClientRect().height > 80", True)
    expect(page, "hero XP populated", "document.querySelector('.pf-hero-xp')?.textContent.trim().length > 1", True)
    capture(page, "pure-focus-progress-card", "focus", ".pf-j-hero")
    capture(page, "xp-and-level-card", "focus", ".pf-j-top")
    expect(page, "streak heatmap populated", "document.querySelectorAll('.pf-hm-cell').length >= 80", True)
    capture(page, "streak-calendar", "focus", ".pf-j-streak")
    expect(page, "quests populated", "document.querySelectorAll('.pf-quest').length >= 3", True)
    capture(page, "daily-quests", "focus", ".pf-quests")

    page.evaluate(FRIENDS_MOCK)
    page.wait_for_timeout(450)
    expect(page, "friends board rows", "document.querySelectorAll('#pfc-friends-card .pfc-fr-row').length", 5)
    expect(page, "friends board ranked", """(() => { const t = document.querySelector('#pfc-friends-card').textContent;
      return t.includes('Sam K.') && t.includes('You') && t.includes('Friends · this week'); })()""", True)
    capture(page, "friends-board", "focus", "#pfc-friends-card")

    page.evaluate("Settings.open('rewards')")
    page.wait_for_timeout(500)
    expect(page, "rewards settings controls", """(() => { const s = document.querySelector('#rewards-settings');
      return !!s && /Motivation/.test(s.textContent) && /Celebrations/.test(s.textContent); })()""", True)
    capture(page, "gamification-settings", "focus", "#rewards-settings")

    # Google Calendar time-block task + school calendar fallback ------------
    page.evaluate("Feeds.openAddSheet()")
    page.wait_for_timeout(450)
    expect(page, "ICS fallback option", "!!document.querySelector('.pfa-sheet') && /Import a .ics file/.test(document.querySelector('.pfa-sheet').textContent)", True)
    capture(page, "school-calendar-fallback")
    page.evaluate("Feeds.closeAddSheet()")

    tasks_view()
    page.wait_for_timeout(250)
    capture(page, "google-calendar-time-block-task", "focus", "#tasks-panel")

    ctx.close()


def verify() -> int:
    from PIL import Image

    expected = set()
    for html in ROOT.glob("*.html"):
        text = html.read_text(encoding="utf-8")
        for name in text.split("assets/screens/")[1:]:
            expected.add(name.split('"')[0])
    missing = [n for n in sorted(expected) if not (OUT / n).is_file()]
    wrong = []
    for p in OUT.glob("*.png"):
        with Image.open(p) as im:
            if im.size != SIZE:
                wrong.append((p.name, im.size))
    print(f"Expected slots: {len(expected)}; generated: {len(list(OUT.glob('*.png')))}")
    print("Missing:", missing)
    print("Wrong-size:", wrong)
    return 1 if missing or wrong else 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--mocks", action="store_true", help="only build external mocks")
    parser.add_argument("--app", action="store_true", help="only build app captures")
    parser.add_argument("--verify", action="store_true", help="check slots and sizes")
    args = parser.parse_args()

    if args.verify and not (args.mocks or args.app):
        return verify()
    if not EXE.exists():
        print(f"Playwright executable not found: {EXE}", file=sys.stderr)
        return 2

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path=EXE)
        if args.mocks or not args.app:
            generate_mocks(browser)
        if args.app or not args.mocks:
            generate_app(browser)
        browser.close()
    return verify()


if __name__ == "__main__":
    raise SystemExit(main())
