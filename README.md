# WB BusTime 🚌

পশ্চিমবঙ্গের সব বাসের রুট ও সময়সূচি: কোন বাস কোন স্টপে কখন পৌঁছাবে।
*Every bus route and timetable in West Bengal, stop by stop.*

| Folder | What it is |
|---|---|
| `app/` | মোবাইল অ্যাপ (Android + iOS): Expo SDK 58, React Native, AdMob |
| `backend/` | **Cloudflare Worker** (API) + **D1** ডাটাবেস। ওয়েবসাইট আর অ্যাডমিন প্যানেলও এখান থেকেই চলে |
| `admin/` | অ্যাডমিন প্যানেল (ওয়েব): React + Vite। Worker-এর সাথে একসাথে ডিপ্লয় হয় |
| `docs/privacy-policy.html` | Play Store-এর জন্য প্রাইভেসি পলিসি (নিজের তথ্য বসিয়ে হোস্ট করুন) |

অ্যাডমিন প্যানেলে যা বদলাবেন (স্টপ, রুট, বাস, সময়, AdMob, ঘোষণা) তা অ্যাপে আপনা থেকেই আপডেট হয়ে যাবে। নতুন বিল্ড লাগবে না।

```
মোবাইল অ্যাপ ──► https://wb-bustime.<আপনার>.workers.dev/api/...   (Cloudflare Worker + D1)
ওয়েবসাইট    ──► https://wb-bustime.<আপনার>.workers.dev/           (একই Worker)
অ্যাডমিন     ──► https://wb-bustime.<আপনার>.workers.dev/admin/     (একই Worker)
```

---

## ১. Cloudflare-এ ব্যাকএন্ড + অ্যাডমিন ডিপ্লয় (ফ্রি প্ল্যানেই চলে)

কম্পিউটারে Node.js 20+ লাগবে। একবারই করতে হবে:

```bash
cd backend
```
```bash
npm install
```
```bash
npm --prefix ../admin install
```
```bash
npx wrangler login
```
ডাটাবেস তৈরি করুন। যে `database_id` দেখাবে, সেটা `backend/wrangler.jsonc`-এ বসান:
```bash
npx wrangler d1 create wb-bustime
```
টেবিল তৈরি করুন:
```bash
npm run db:migrate:remote
```
(ঐচ্ছিক) নমুনা ডেটা দিতে চাইলে। পরে অ্যাডমিন থেকে মুছে দেবেন:
```bash
npm run db:seed:remote
```
অ্যাডমিন লগইন সেট করুন। প্রতিটা কমান্ড মান চাইবে, টাইপ করে Enter দিন:
```bash
npx wrangler secret put ADMIN_EMAIL
```
```bash
npx wrangler secret put ADMIN_PASSWORD
```
`JWT_SECRET`-এ অন্তত ৩২ অক্ষরের এলোমেলো লেখা দিন:
```bash
npx wrangler secret put JWT_SECRET
```
ডিপ্লয় (ওয়েবসাইট + অ্যাডমিন বিল্ড + Worker একসাথে):
```bash
npm run deploy
```
শেষে একটা URL দেখাবে, যেমন `https://wb-bustime.yourname.workers.dev`।
- **`/`**: পাবলিক **ওয়েবসাইট**। মোবাইল অ্যাপটাই ব্রাউজারে চলে, তাই খোঁজ, টাইমলাইন সবই আছে।
- **`/bus/bankura-to-sarenga`, `/bus-stop/sarenga`, `/bus-route/...`**: Google-এর জন্য তৈরি পেজ। প্রতিটা রুট আর স্টপের আলাদা পেজ, যাতে কেউ "Bankura to Sarenga bus time" লিখে খুঁজলে আপনার সাইট আসে। `sitemap.xml` আর `robots.txt` নিজে থেকেই তৈরি হয়। **Google Search Console**-এ সাইট যোগ করে `/sitemap.xml` জমা দিন।
- **`/admin/`**: **অ্যাডমিন প্যানেল**। ADMIN_EMAIL / ADMIN_PASSWORD দিয়ে লগইন করুন।
- এই URL-টাই মোবাইল অ্যাপের `EXPO_PUBLIC_API_URL`।
- নিজের ডোমেইন চাইলে Cloudflare Dashboard → Workers → wb-bustime → Settings → Domains থেকে যোগ করুন।

পরে কোড বদলালে শুধু `npm run deploy` চালালেই হবে।

**লোকাল টেস্ট:** `backend/.dev.vars.example` কপি করে `backend/.dev.vars` বানান, তারপর `npm run db:migrate:local`, `npm run db:seed:local`, `npm run build:site`, `npm run dev` চালান (http://localhost:8787)। অ্যাডমিন UI নিয়ে কাজ করতে চাইলে আরেকটা টার্মিনালে `cd admin && npm run dev` চালান।

অ্যাডমিনে যা যা আছে: Dashboard, Stops, Routes (স্টপের ক্রম + মিনিট অফসেট), Trips (শুরুর সময় দিলে সব স্টপের সময় অটো তৈরি হয়, তারপর এডিট করা যায়), **CSV Bulk Import** (একসাথে হাজার হাজার বাস, all-or-nothing), **App Settings** (AdMob IDs, অ্যাড চালু/বন্ধ, কতবার পর পর interstitial, ঘোষণা, ফোর্স আপডেট, মেইনটেন্যান্স মোড), Feedback (ইউজারদের ভুল-সময়ের রিপোর্ট)।

**খরচ ও স্কেল:** Cloudflare-এর ফ্রি প্ল্যানে দিনে ১ লাখ Worker request আর D1-এ দিনে ৫০ লাখ row read পাওয়া যায়। স্টপ, রুট আর খোঁজের ফলাফল Cloudflare-এর edge-এ cache হয়, আর অ্যাপ নিজেও ফোনে cache রাখে। তাই প্রথম দিকে ফ্রি প্ল্যানেই চলবে। দৈনিক ইউজার কয়েক হাজার ছাড়ালে Workers Paid প্ল্যানে ($5/মাস) চলে যাবেন।

## ৩. মোবাইল অ্যাপ

```bash
cd app
```
```bash
cp .env.example .env
```
`.env`-এ `EXPO_PUBLIC_API_URL=https://wb-bustime.yourname.workers.dev` বসান (ধাপ ১-এর URL)। `.env` না দিলে অ্যাপ বিল্ট-ইন ডেমো ডেটা দেখায়।
```bash
npm install
```

**APK / Play Store বিল্ড** (EAS ক্লাউড, Android Studio লাগবে না):
```bash
npx eas-cli@latest login
```
```bash
npx eas-cli@latest env:create --name EXPO_PUBLIC_API_URL --value https://wb-bustime.yourname.workers.dev --environment production --environment preview --visibility plaintext
```
```bash
npx eas-cli@latest build -p android --profile preview
```
(`preview` = টেস্ট করার APK, `production` = Play Store-এর জন্য `.aab`)

> ⚠️ AdMob-এর অ্যাড `Expo Go`-তে চলে না। টেস্ট করতে `preview` APK বা `development` বিল্ড ব্যবহার করুন।

## ৪. AdMob: খুব জরুরি

| কী | কোথায় বসাবেন | কখন বদলায় |
|---|---|---|
| **App ID** (`ca-app-pub-xxx~yyy`) | `app/app.json` → `react-native-google-mobile-ads` → `androidAppId` / `iosAppId` | শুধু নতুন বিল্ডে (Google-এর নিয়ম: এটা অ্যাপের ভেতরে বেক করা থাকে) |
| **Ad Unit IDs** (`ca-app-pub-xxx/zzz`): Banner, Interstitial, App Open | অ্যাডমিন → App Settings | সঙ্গে সঙ্গে, বিল্ড ছাড়াই |
| অ্যাড চালু/বন্ধ, কোন পেজে ব্যানার, কত ক্লিক পর পর interstitial, সর্বনিম্ন গ্যাপ | অ্যাডমিন → App Settings | সঙ্গে সঙ্গে |

এখন `app.json`-এ Google-এর **টেস্ট App ID** আছে। Play Store-এ দেওয়ার আগে নিজের আসল App ID বসাতেই হবে। ডেভেলপমেন্ট বিল্ডে (`__DEV__`) অ্যাপ সবসময় টেস্ট অ্যাড দেখায়, যাতে আপনার অ্যাকাউন্ট ব্যান না হয়। নিজের অ্যাডে নিজে কখনো ক্লিক করবেন না।

## ৫. Play Store-এ দেওয়ার আগে চেকলিস্ট

- [ ] `app/app.json`: `android.package` (এখন `in.wbbustime.app`) নিজের মতো বদলান। **একবার পাবলিশ করার পর আর বদলানো যায় না।**
- [ ] `app/app.json`: আসল AdMob App ID বসান
- [ ] প্রতিটা নতুন রিলিজে `android.versionCode` ১ করে বাড়ান (ফোর্স আপডেট এটা দিয়েই কাজ করে)
- [ ] `docs/privacy-policy.html`-এ তারিখ + ইমেল বসিয়ে হোস্ট করুন (GitHub Pages / Netlify), লিংক অ্যাডমিন → Settings → Privacy URL-এ আর Play Console-এ দিন
- [ ] Play Console → Data safety: "Device or other IDs" (অ্যাডের জন্য) ঘোষণা করুন
- [ ] Play Console → Ads: "Contains ads" = Yes
- [ ] নমুনা (seed) ডেটা মুছে আসল সময়সূচি দিন

## ফিচার

- 🔎 দুই স্টপের মধ্যে বাস খোঁজা: ছাড়ার সময়, পৌঁছানোর সময়, সময় লাগবে কতক্ষণ, "আর ২৫ মিনিট" লাইভ কাউন্টডাউন
- 🚏 প্রতিটা স্টপের Departure Board: এই স্টপে কোন বাস কখন আসে, গন্তব্য অনুযায়ী ফিল্টার
- 🗺️ লাইভ টাইমলাইন: সময়সূচি অনুযায়ী বাস এখন কোথায়, অ্যানিমেটেড বাস চলছে
- 🛣️ রুট ব্রাউজ: যাওয়া/ফেরা আলাদা, রুটের সব স্টপ, কোনো স্টপের নাম দিয়ে রুট খোঁজা
- ❤️ বাস আর খোঁজ সেভ করা, সাম্প্রতিক খোঁজ
- 🇮🇳 বাংলা / English (বাংলা সংখ্যা সহ), লাইট / ডার্ক থিম, ১২/২৪ ঘণ্টা
- 📶 অফলাইন ক্যাশ: দুর্বল নেটেও শেষ দেখা ডেটা দেখায়
- 🚩 ভুল সময় / বাস নেই রিপোর্ট, সরাসরি অ্যাডমিনে আসে
- 🔔 ঘোষণা ব্যানার, ফোর্স/সফট আপডেট, মেইনটেন্যান্স মোড (সব অ্যাডমিন থেকে)
- 💰 AdMob: Banner, Interstitial (ফ্রিকোয়েন্সি কন্ট্রোল), App Open, GDPR consent (UMP)
- ✨ অ্যানিমেশন: চলন্ত বাস হিরো, স্প্রিং প্রেস, ফ্লোটিং ট্যাব বার, স্টাগারড লিস্ট, পালস কাউন্টডাউন, স্কেলেটন লোডার

## সময় কীভাবে সেভ হয়

D1 ডাটাবেসে সময় রাখা হয় "মাঝরাত থেকে কত মিনিট" হিসেবে (সকাল ৮:০৫ = 485)। 1440-এর বেশি মানে পরের দিন (নাইট বাস)। অ্যাডমিন প্যানেল HH:MM-এ দেখায়, তাই এটা নিয়ে ভাবতে হবে না।
