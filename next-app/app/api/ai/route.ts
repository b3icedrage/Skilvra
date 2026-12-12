import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "../../../../server/firebase-admin";
import { buildStudioSystemPrompt, getNvidiaModel } from "../../../../api/_lib/studio-ai";
export const runtime = "nodejs";
const validRoles = new Set(["user","assistant"]);
export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return NextResponse.json({error:"Sign in to use Skilvra AI."},{status:401});
    let uid: string;
    try { uid = (await adminAuth().verifyIdToken(token,true)).uid; } catch { return NextResponse.json({error:"Your session expired. Sign in again."},{status:401}); }
    const body = await req.json();
    const messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
    if (!messages.length || messages.some((m: any) => !m || !validRoles.has(m.role) || typeof m.content !== "string" || m.content.length > 12000)) return NextResponse.json({error:"Send a valid conversation (up to 12,000 characters per message)."}, {status:400});
    const key = process.env.NVIDIA_API_KEY?.trim();
    if (!key) return NextResponse.json({error:"AI is not configured. Add NVIDIA_API_KEY to the Vercel environment."},{status:503});
    const db = adminDb();
    const month = new Date().toISOString().slice(0,7);
    const usageRef = db.collection("aiUsage").doc(uid+"_"+month);
    const subSnap = await db.collection("aiSubscriptions").doc(uid).get();
    const sub = subSnap.data();
    const plan = sub?.status === "active" ? String(sub.plan || "free") : "free";
    const limit = ({free:40,pro:1200,business:5000} as Record<string,number>)[plan] || 40;
    const reservation = await db.runTransaction(async tx => { const snap = await tx.get(usageRef); const count = Number(snap.data()?.count || 0); if (count >= limit) return {ok:false,count}; tx.set(usageRef,{uid,month,count:count+1,updatedAt:new Date()},{merge:true}); return {ok:true,count:count+1}; });
    if (!reservation.ok) return NextResponse.json({error:"You have reached this month's AI message limit.",usage:{plan,used:reservation.count,limit}},{status:429});
    const release = async () => db.runTransaction(async tx => { const s=await tx.get(usageRef); const n=Number(s.data()?.count||0); if(n>0) tx.set(usageRef,{count:n-1,updatedAt:new Date()},{merge:true}); });
    try {
      const upstream = await fetch("https://integrate.api.nvidia.com/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model:getNvidiaModel(),messages:[{role:"system",content:buildStudioSystemPrompt(body.studio,body.context)},...messages],temperature:0.7,max_tokens:1400,stream:false}),signal:AbortSignal.timeout(50000)});
      const raw = await upstream.text(); let data:any={}; try{data=JSON.parse(raw)}catch{}
      if(!upstream.ok){await release(); const msg=upstream.status===429?"NVIDIA is rate limited. Try again shortly.":upstream.status===401?"NVIDIA rejected the server API key. Check Vercel settings.":"The AI provider is temporarily unavailable. Please retry."; return NextResponse.json({error:msg},{status:upstream.status===429?429:502});}
      const answer=data.choices?.[0]?.message?.content?.trim(); if(!answer){await release();return NextResponse.json({error:"The AI returned an empty response. Please retry."},{status:502});}
      return NextResponse.json({text:answer,usage:{plan,used:reservation.count,limit,remaining:Math.max(0,limit-reservation.count)}});
    } catch { await release(); return NextResponse.json({error:"The AI request timed out or could not connect. Please retry."},{status:502}); }
  } catch (e) { console.error("[Skilvra AI]",e instanceof Error?e.message:"Unknown error"); return NextResponse.json({error:"Skilvra could not complete this request. Please try again."},{status:500}); }
}
