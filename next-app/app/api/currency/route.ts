import { NextResponse } from "next/server";
export const revalidate = 3600;
export async function GET(){try{const r=await fetch("https://open.er-api.com/v6/latest/USD",{next:{revalidate:3600}});if(!r.ok)throw new Error("rates unavailable");const d=await r.json();if(d.result!=="success")throw new Error("rates unavailable");return NextResponse.json({base:"USD",rates:d.rates,updatedAt:d.time_last_update_utc});}catch{return NextResponse.json({error:"Live exchange rates are temporarily unavailable."},{status:503});}}
