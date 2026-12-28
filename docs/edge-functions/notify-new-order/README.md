# Order Notifications — setup checklist

This pipeline emails the SME owner and pushes an in-app toast the moment a
new row lands in `public.orders`.

## 1 · Run the SQL migration

Open Supabase → SQL Editor and run:

```
docs/migrations/2026-04-18_order_notifications.sql
```

This creates the `sme_notifications` table, RLS policies, and adds it to
the realtime publication.

## 2 · Deploy the edge function

In Supabase → Edge Functions → Create function, name it **`notify-new-order`**
and paste the contents of:

```
docs/edge-functions/notify-new-order/index.ts
```

In the function's settings:

- Set **Verify JWT** = OFF (the function authenticates the webhook by a shared
  header secret).
- Add these secrets:
  | Name                       | Value                                          |
  |----------------------------|------------------------------------------------|
  | `RESEND_API_KEY`           | Your Resend API key (https://resend.com)       |
  | `ORDER_WEBHOOK_SECRET`     | Long random string generated locally (below)   |
  | `ORDER_EMAIL_FROM`         | e.g. `Hive Orders <orders@yourdomain.com>`     |

Generate `ORDER_WEBHOOK_SECRET` locally (do not commit it):

```bash
openssl rand -hex 32
```

Set it as an Edge Function secret either in the dashboard (Edge Functions →
`notify-new-order` → Secrets) or with the CLI after linking the project:

```bash
supabase secrets set ORDER_WEBHOOK_SECRET=<the-generated-value>
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically.
Do not put the service role key in webhook headers.

## 3 · Wire up the database webhook

Supabase → Database → Webhooks → **Create a new hook**:

- **Name**: `notify_new_order`
- **Table**: `public.orders`
- **Events**: ✅ Insert
- **Type**: HTTP Request
- **Method**: POST
- **URL**: `https://<your-project-ref>.supabase.co/functions/v1/notify-new-order`
- **HTTP Headers**:
  ```
  Content-Type: application/json
  x-webhook-secret: <same value as ORDER_WEBHOOK_SECRET above>
  ```

Order of operations matters because the function now fails closed:

1. Generate the secret and set `ORDER_WEBHOOK_SECRET` on the function.
2. Update the webhook header `x-webhook-secret` to the same value.
3. Deploy the updated `notify-new-order` function.
4. Place a test order and confirm the notification/email arrive.

Save. The next order placed via the storefront should:

1. Insert the row in `orders`
2. Trigger the webhook
3. Email the SME owner and insert a row in `sme_notifications`
4. The retailer studio (subscribed via realtime) shows an in-app toast.

## 4 · In-app realtime listener (already wired in the app)

The studio components subscribe to `sme_notifications` and render a toast
on every insert — no extra setup required.
