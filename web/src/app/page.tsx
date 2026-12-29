import { redirect } from 'next/navigation';
// The lanes map is the front page: where every container is, and which lanes are bleeding.
export default function Home() { redirect('/lanes'); }
