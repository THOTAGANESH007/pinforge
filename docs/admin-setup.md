# The admin page: setting it up

The admin is at `/admin` on the website. It stores everything (team, lessons, courses, Community settings) in a database.

## 1. Make the database (Neon, free)

1. Sign in at neon.tech and create a project (any name, the region closest to Render's).
2. Copy the **connection string**. It looks like `postgresql://user:password@ep-....neon.tech/neondb?sslmode=require`.

1 GB is plenty: all 106 lessons are about 2 MB of text. Pictures and videos are not stored in the database.

## 2. Tell Render about it

In Render, open the pinforge service, then **Environment**, and add:

| Key | Value |
|---|---|
| `DATABASE_URL` | the Neon connection string |
| `ADMIN_PASSWORD` | the first password for the admin account (at least 10 characters) |
| `ADMIN_EMAIL` | `akashrommala@gmail.com` (already the default) |
| `CONTACT_EMAIL` | optional: where Contact page messages are mailed (default `akashreddy7778@gmail.com`; needs email sending set up). Every message is also in the admin, under **Messages** |

Save. Render redeploys by itself.

Without `DATABASE_URL` the admin still works, but in a temporary file that is lost at every redeploy; the admin shows a yellow "Test mode" note.

## 3. Sign in

Open `https://<your site>/admin/`, sign in with the admin email and `ADMIN_PASSWORD`. Then change the password under your name (bottom left): `ADMIN_PASSWORD` is only used for the first sign-in, so you can remove it from Render afterwards.

No `ADMIN_PASSWORD`? The server log (Render, **Logs**) prints a one-time link `/admin/#setup=...`, valid 24 hours, to choose the password.

Forgot the password? Set `ADMIN_PASSWORD` to a new one and `ADMIN_PASSWORD_RESET` to `1`, let it redeploy, sign in, then remove both.

## 4. Invite the team

**Team and roles**, then **Invite someone**: type their email, pick a role, press **Make invite link**, copy the link and send it to them (WhatsApp, email). It works once, for 7 days.

| Role | Can |
|---|---|
| Writer | write lessons, send them for review |
| Editor | also publish and hide lessons, change courses, review Community projects |
| Admin | everything, plus invite and remove people, and the activity log |

## What happens to lessons written in the repository

Lessons in `content/lpc1768/*.md` are copied into the database at every start, unless someone has edited that lesson in the admin since (then the admin's version wins). Their front matter says whether they are published.
