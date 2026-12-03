# VEXORA Auto Role Manager

A standalone Discord.js v14 bot for staff-requested, approver-authorized role changes.

## What it does
- Staff submit `/role request` for a role add/remove.
- The bot checks requester eligibility and a strict managed-role allowlist.
- Approvers can use approval buttons or `/role approve` / `/role deny`.
- The bot performs the role change and writes an audit log.
- Optional automatic join role (`AUTO_ROLE_ID`).
- Detects out-of-workflow changes to configured managed roles and alerts the audit channel. Detection is alert-only; it does not automatically undo changes.
- Request state is stored in `data/requests.json`.

## Requirements
- Node.js 20.11+
- A Discord application/bot
- A VEXORA server where you can manage roles and integrations

## 1. Create the Discord application
1. Open https://discord.com/developers/applications and create an application named `VEXORA Role Manager`.
2. Open **Bot** and add a bot if needed. Copy its token once; keep it private.
3. Under **Bot → Privileged Gateway Intents**, enable **Server Members Intent**. No Message Content intent is needed.
4. Under **OAuth2 → URL Generator**, select scopes `bot` and `applications.commands`.
5. Select bot permissions `Manage Roles`, `View Channels`, `Send Messages`, `Embed Links`, and `Read Message History`.
6. Use the generated URL to add the bot to VEXORA.

## 2. Prepare Discord roles and channels
1. Create a private text channel such as `#role-approvals` and allow approvers to view it. Allow the bot to view/send messages/embed links there.
2. Create or choose an audit channel. It can be the same channel.
3. Create staff roles that may request changes and separate approver roles.
4. Remove `Administrator` and `Manage Roles` from ordinary staff and approvers. Give them only the permissions needed for their jobs. Server owner retains ultimate control.
5. In **Server Settings → Roles**, move the bot's highest role above every role it needs to assign, but below the server owner-controlled roles. Never put the bot above roles with permissions you do not intend it to manage.
6. Do not include dangerous roles (Administrator, Manage Server, Manage Roles, etc.) in `MANAGED_ROLE_IDS`.

## 3. Configure locally
1. Copy `.env.example` to `.env`.
2. Fill in `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`, `OWNER_IDS`, `REQUESTER_ROLE_IDS`, `APPROVER_ROLE_IDS`, `MANAGED_ROLE_IDS`, and channel IDs.
3. IDs are comma-separated for role/user lists. Use Discord Developer Mode → right-click item → Copy ID.
4. Optional `AUTO_ROLE_ID` must also be included in `MANAGED_ROLE_IDS`.
5. Do not upload `.env` to GitHub or share the token.

## 4. Test on your computer (Windows)
Open Command Prompt in this project folder:

```bat
npm install
npm run deploy
npm start
```

`npm run deploy` registers guild-specific slash commands. Run it again whenever commands change.

## 5. Deploy to Bot-Hosting.net
1. Create a new **Application** deployment with **Node.js** runtime.
2. Upload this project as a ZIP, or connect its private GitHub repository. Do not upload `node_modules` or `.env`.
3. Extract the ZIP so `package.json` is in the deployment root.
4. Add the environment variables from `.env.example` in the deployment's environment/settings panel.
5. Set the entry file/start command to `src/index.js` / `npm start` (or `node src/index.js`).
6. Install dependencies through the package manager/Startup option using the host's supported method. `package.json` lists the dependencies.
7. Start the deployment and check the console for `VEXORA Role Manager online`.
8. Run `npm run deploy` once from the host console if available, or run it locally after configuring the same environment variables.

Follow the current host guide: https://bot-hosting.net/docs/guides/set-up-a-deployment

## 6. Commands
- `/role request member role action reason`
- `/role pending` (approvers only)
- `/role approve id` (approvers only)
- `/role deny id reason` (approvers only)
- `/role managed`
- `/vexora-help`

## Security model and limitations
Discord server owners cannot be restricted by a bot. Members with `Administrator` or `Manage Roles` can bypass the bot workflow, so remove those permissions from all staff who must be restricted. The bot can only assign roles below its highest role and only roles in `MANAGED_ROLE_IDS`. Approval is not a two-person rule in this starter version: an approver can approve a request they submitted if they also have requester and approver access. For stricter separation, configure approver and requester roles separately and do not give both to the same people.

The audit observer is best-effort because Discord audit logs can arrive asynchronously. It alerts; it does not guarantee prevention or automatic rollback. Keep Discord's own audit log enabled and review alerts.

## Persistence
`data/requests.json` is stored on the deployment filesystem. Download backups regularly or move to a managed database before relying on this for high-volume or critical role operations. Do not run multiple bot instances against the same JSON file.
