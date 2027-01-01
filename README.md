# 11:11 Academy ERP

A lightweight web ERP for coaching institutes, built for 11:11 Academy in Thiruvottiyur, Chennai. It runs as a single-page web app with a Supabase backend.

Live site: https://11-11-erp.vercel.app/ (login required)

## Features

- Student admissions, enquiries and employee records
- Attendance with arrival times
- Part-wise fee plans
- Class-wise marks for Grades 5–12, CBSE and State Board
- Reports and PDF sharing
- Text and voice assistant
- Logins for Super Admin, Admin and Academy Head

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The whole app: screens, styles and logic |
| `config.js` | Supabase connection settings |
| `supabase-setup.sql` | Database tables, roles and access rules |
| `supabase/functions/admin-users/` | Server function behind the Users & logins screen |
| `app-version.json` | Newest Android app version and its download link |
| `supabase.js` | Bundled Supabase client library |
| `sw.js`, `manifest.json` | Offline support and install settings |

## Set up your own copy

1. Create a Supabase project and run `supabase-setup.sql` in its SQL Editor.
2. Add your own login under Authentication > Users, then run the commented lines at the end of the SQL file with your email to become Super Admin.
3. In `config.js`, replace the Supabase URL, anon key, site URL and admin URL with your own.
4. Replace the academy's name, logo, contact details and search verification tags in `index.html`, `manifest.json`, `robots.txt` and `sitemap.xml`.
5. Host the folder on Vercel or any static host.

The Users & logins screen also needs the `admin-users` function. Deploy it with the Supabase CLI:

```
supabase functions deploy admin-users --no-verify-jwt
```

The function checks the caller's login and Super Admin role itself, which is why the gateway check is off.

## Android app updates

Android apps from version 3.0 load the live site. When one opens, it compares its own version with `app-version.json` and offers the download if it is older. To release a new version, set `version` and `url` (an https link to the APK, on a different domain from the site). With an empty `url`, no prompt is shown.

## Security

- The anon key in `config.js` is meant to be public. Access is controlled by the row level security rules in `supabase-setup.sql`.
- New logins and resets get a random password, shown once to the Super Admin.
- Never commit passwords, service role keys or student data.

## Licence

The code is under the [MIT License](LICENSE). The 11:11 Academy and Drift Media names and logos are not covered by it. `supabase.js` is a third-party library under its own licence.

Developed by Dhanush, Drift Media.
