import { cert, getApp, getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
function getAdminApp(){
  if(getApps().length)return getApp();
  const raw=process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if(raw){const account=JSON.parse(raw);return initializeApp({credential:cert(account),projectId:account.project_id});}
  return initializeApp({credential:applicationDefault(),projectId:process.env.FIREBASE_PROJECT_ID});
}
export function adminAuth(){return getAuth(getAdminApp());}
export function adminDb(){return getFirestore(getAdminApp());}
