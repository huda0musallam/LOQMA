import type { Metadata } from 'next';
import { DonationDetail } from '../DonationDetail';

export const metadata: Metadata = { title: 'تفاصيل التبرع' };
export default async function DonationDetailsPage({params}:{params:Promise<{id:string}>}){const {id}=await params;return <DonationDetail id={id}/>;}
