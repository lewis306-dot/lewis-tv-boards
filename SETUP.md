# Lewis TV Control: setup

The existing master page at lewis-tv-boards.netlify.app does not change. This adds:

- `/control`: the dashboard where you add TVs and choose their screens
- `/tv`: the page every TV runs
- `tizen/`: the Samsung TV app, which opens `/tv` full screen

## 1. Settings in Netlify (project lewis-tv-boards, Environment variables)

| Name | Value |
| --- | --- |
| `TV_CONTROL_PIN` | The bootstrap / recovery admin sign-in for `/control`: username `admin`, password = this code (6 to 12 digits). Once signed in with it, add individual accounts under **Users** — each person then signs in with their own username and password, and admins can reset passwords, turn accounts off, or remove them there. Individual passwords are stored hashed in Netlify Blobs (store `lewis-tv-users`), never in plain text. |
| `TV_CONTROL_SECRET` | Any long random text, at least 24 characters. Nobody types this. Set it once and leave it: changing it changes the codes shown on TVs waiting to be added. |
| `TV_BOARD_KEY` | The key the boards already use at the end of their links (`?key=`). |

Deploy after adding them.

## 2. Start with the web browser (no app needed)

1. On the TV, open the web browser at `lewis-tv-boards.netlify.app/tv`.
2. The TV shows a 5-character code.
3. On your phone or computer, open `/control`, choose **Add a TV**, enter the code, and name the TV.
4. Choose its screens and send. From here on, everything is remote.

Save each password board's code once under **Screens**. TVs then open those boards without anyone typing.

## 3. The Samsung TV app

The app removes the browser's address bar, keeps the TV awake, reconnects after an outage, and remembers which TV it is even if it is reinstalled. New boards never need a new app.

Before you start: the TV and the computer must be on the same network. Try one TV first.

**On the computer (once)**

1. Install Tizen Studio from developer.samsung.com. In Package Manager, add **TV Extensions** and **Samsung Certificate Extension**.
2. Write down the computer's IP address.

**On each TV**

1. Update the TV's software.
2. Open **Apps**, then **App Settings**, and press **1 2 3 4 5** on the remote.
3. Turn **Developer mode** on, enter the computer's IP address, choose OK, and restart the TV.
4. Leave Developer mode on. Users report that turning it off removes the app.
5. Write down the TV's IP address (Settings, Network) and its Unique ID (Settings, Support, About TV).

**Sign and install**

1. In Tizen Studio open **Tools > Certificate Manager**. Create a **Samsung** certificate for **TV** and sign in with a company Samsung account. Add the Unique ID of every TV at that store. One certificate holds up to 50 TVs, so make one per store.
2. Import the `tizen` folder as a Tizen project.
3. Open **Tools > Device Manager**, then Remote Device Manager, add the TV by its IP address, and switch the connection on.
4. Right-click the project and choose **Run As > Tizen Web Application**.
5. The TV opens the app and shows its code. Add it in `/control`.

Keep a backup of the certificate files and their password. A TV that is not in the certificate refuses the app, so a new TV means adding its ID and signing again.

**TV settings to change**

- Turn on **Autorun Last App** (Settings, General, Smart Features; newer TVs call it Start Screen Options). This does not work with every app or model, so test it on yours by switching the TV off and on.
- Turn off auto power off, the sleep timer and eco power saving.

To close the app on the TV, press Back three times quickly.

## 4. Changes to other boards

The Manager Scoreboard already accepts its code in its link. The `board-changes` folder has the same change for:

- `lfs-service-dashboard/public/index.html`
- `lewis-sales-board/public/service.html`

The CDJR Service Appts board (private repo) needs the same change and is not included.

## Good to know

- TVs notice a change within about a minute. After 9 PM and before 6 AM they check every 5 minutes.
- If the internet drops, TVs keep the last screens up. An app that starts during an outage waits and connects by itself.
- Most boards need a 2022 or newer Samsung TV when run in the app. `/control` warns you if a TV is too old.
- This cannot turn TVs on or off.
