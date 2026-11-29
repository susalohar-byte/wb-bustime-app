# WB BusTime 🚌

পশ্চিমবঙ্গের সব বাসের রুট ও সময়সূচি: কোন বাস কোন স্টপে কখন পৌঁছাবে।
*Every bus route and timetable in West Bengal, stop by stop.*

| Folder | What it is |
|---|---|
| `app/` | মোবাইল অ্যাপ (Android + iOS): Expo SDK 58, React Native, AdMob |
| `admin/` | অ্যাডমিন প্যানেল (ওয়েব): React + Vite |
| `supabase/` | ডাটাবেস: `schema.sql` (টেবিল, সিকিউরিটি, ফাংশন) + `seed.sql` (নমুনা ডেটা) |
| `docs/privacy-policy.html` | Play Store-এর জন্য প্রাইভেসি পলিসি (নিজের তথ্য বসিয়ে হোস্ট করুন) |

অ্যাডমিন প্যানেলে যা বদলাবেন (স্টপ, রুট, বাস, সময়, AdMob, ঘোষণা) তা অ্যাপে আপনা থেকেই আপডেট হয়ে যাবে। নতুন বিল্ড লাগবে না।

---

## ১. Supabase সেটআপ (ব্যাকএন্ড, ফ্রি)

1. https://supabase.com এ নতুন প্রজেক্ট খুলুন (Region: **Mumbai**)।
2. **SQL Editor** খুলে `supabase/schema.sql` পুরোটা পেস্ট করে **Run** চাপুন।
3. (ঐচ্ছিক) নমুনা ডেটার জন্য `supabase/seed.sql` রান করুন। পরে অ্যাডমিন থেকে মুছে দেবেন।
4. **Authentication → Users → Add user**: নিজের ইমেল + পাসওয়ার্ড দিয়ে অ্যাডমিন ইউজার বানান।
5. SQL Editor-এ এটা রান করুন (ইমেল বদলে):
   ```sql
   insert into public.admins (user_id, email)
   select id, email from auth.users where email = 'you@example.com';
   ```
6. **Project Settings → API** থেকে `Project URL` আর `anon public` key কপি করুন।

## ২. অ্যাডমিন প্যানেল

```bash
cd admin
```
```bash
cp .env.example .env
```
`.env`-এ `VITE_SUPABASE_URL` আর `VITE_SUPABASE_ANON_KEY` বসান, তারপর:
```bash
npm install
```
```bash
npm run dev
```
লাইভ করতে: Vercel/Netlify-তে `admin` ফোল্ডার ডিপ্লয় করুন, আর বিল্ড করার **আগে** ওই দুটো env variable সেট করুন। বিস্তারিত `admin/README.md`-তে।

অ্যাডমিনে যা যা আছে: Dashboard, Stops, Routes (স্টপের ক্রম + মিনিট অফসেট), Trips (শুরুর সময় দিলে সব স্টপের সময় অটো তৈরি হয়, তারপর এডিট করা যায়), **CSV Bulk Import** (একসাথে হাজার হাজার বাস), **App Settings** (AdMob IDs, অ্যাড চালু/বন্ধ, কতবার পর পর interstitial, ঘোষণা, ফোর্স আপডেট, মেইনটেন্যান্স মোড), Feedback (ইউজারদের ভুল-সময়ের রিপোর্ট)।

## ৩. মোবাইল অ্যাপ

```bash
cd app
```
```bash
cp .env.example .env
```
`.env`-এ `EXPO_PUBLIC_SUPABASE_URL` আর `EXPO_PUBLIC_SUPABASE_ANON_KEY` বসান। `.env` না দিলে অ্যাপ বিল্ট-ইন ডেমো ডেটা দেখায়।
```bash
npm install
```

**APK / Play Store বিল্ড** (EAS ক্লাউড, Android Studio লাগবে না):
```bash
npx eas-cli@latest login
```
```bash
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://YOUR.supabase.co --environment production --environment preview --visibility plaintext
```
```bash
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value YOUR_ANON_KEY --environment production --environment preview --visibility plaintext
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

ডাটাবেসে সময় রাখা হয় "মাঝরাত থেকে কত মিনিট" হিসেবে (সকাল ৮:০৫ = 485)। 1440-এর বেশি মানে পরের দিন (নাইট বাস)। অ্যাডমিন প্যানেল HH:MM-এ দেখায়, তাই এটা নিয়ে ভাবতে হবে না।
