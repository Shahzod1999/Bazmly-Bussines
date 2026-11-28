import { redirect } from "next/navigation";

// Bazmly Business: bosh sahifa — hamkor paneli (kirish qilinmagan bo'lsa panel o'zi /login'ga yuboradi)
export default function Home() {
  redirect("/admin");
}
