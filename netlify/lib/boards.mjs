// The Lewis boards every TV can show. Add more from the control page (Screens > Add a screen); edit here only to change these.
// shared: opened with the TV_BOARD_KEY setting.  password: asks for its own 5-digit code, saved once on the control page.
export const BOARDS = [
  { id: "sales",         name: "Sales Score Board",            sub: "All 3 stores · standings, goals & today",        group: "Sales",   url: "https://lfs-salesdashboard.netlify.app/",             dwell: 60, shared: true, archive: true },
  { id: "lfs-sales",     name: "Lewis Ford Sales",             sub: "Lewis Ford · standings & today's appointments",  group: "Sales",   url: "https://lfs-salesdashboard.netlify.app/lfs.html",     dwell: 60, shared: true, archive: true },
  { id: "cdjr-sales",    name: "Lewis CDJR Sales",             sub: "Lewis CDJR · standings & today's appointments",  group: "Sales",   url: "https://lewis-cdjr-sales-board.netlify.app/",         dwell: 60, shared: true, archive: true },
  { id: "farm",          name: "FARM Pre-Owned (CDJR)",        sub: "Lewis CDJR · Farm pre-owned team",               group: "Sales",   url: "https://lfs-salesdashboard.netlify.app/farm.html",    dwell: 45, shared: true, archive: true },
  { id: "managers",      name: "Lewis Manager Scoreboard",     sub: "All stores · sales & finance manager rankings",  group: "Sales",   url: "https://lewis-manager-scoreboard.netlify.app/",       dwell: 30, restart: true, password: true, archive: true },
  { id: "advisors",      name: "Service Advisor Scoreboard",   sub: "All stores · service advisor rankings",          group: "Service", url: "https://advisor-scoreboard.netlify.app/",             dwell: 45, shared: true },
  { id: "lfs-dashboard", name: "Lewis Ford Service Dashboard", sub: "Lewis Ford service · sales, ROs, MPI & ELR",     group: "Service", url: "https://lfs-service-dashboard.netlify.app/",          dwell: 60, restart: true, password: true }, 
  { id: "cdjr-dashboard", name: "Lewis CDJR Service Dashboard", sub: "Lewis CDJR service · sales, ROs, MPI & ELR",     group: "Service", url: "https://cdjr-service-dashboard.netlify.app/",          dwell: 60, restart: true, password: true },
  { id: "lfs-tech",      name: "Lewis Ford Tech Hours",        sub: "Lewis Ford service · technician flagged hours",  group: "Service", url: "https://lfs-techboard.netlify.app/",                  dwell: 30, shared: true },
  { id: "cdjr-tech",     name: "Lewis CDJR Tech Hours",        sub: "Lewis CDJR service · technician flagged hours",  group: "Service", url: "https://cdjr-techboard.netlify.app/",                 dwell: 30, shared: true },
  { id: "lfs-service",   name: "Lewis Ford Service Appts",     sub: "Lewis Ford service · today's appointments",      group: "Service", url: "https://lfs-salesdashboard.netlify.app/service.html", dwell: 90, restart: true, password: true },
  { id: "cdjr-service",  name: "CDJR Service Appts",           sub: "Lewis CDJR service · today's appointments",      group: "Service", url: "https://cdjr-appointment-board.netlify.app/",         dwell: 90, restart: true, password: true }
];
