import { redirect } from 'next/navigation';

// web.bees.uz — faqat Telegram Mini App. Bosh sahifa /user ga yo'naltiriladi.
export default function Home() {
  redirect('/user');
}
