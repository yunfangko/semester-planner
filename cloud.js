import {cloudConfig} from './cloud-config.js';
import {emptyState,validateState} from './core.js';
import {boundedFetch} from './network.js';
import {loadCloudSession} from './cloud-bootstrap.js';
let clientPromise;
export const cloudEnabled=!!cloudConfig;
async function client() {
  if(!clientPromise) clientPromise=import('./vendor/supabase.js').then(({createClient})=>createClient(cloudConfig.url,cloudConfig.publishableKey,{global:{fetch:boundedFetch},auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})).catch(error=>{clientPromise=null;throw error;});
  return clientPromise;
}
function check(error) {
  if(!error) return;
  if(error.message?.includes('PLANNER_REVISION_CONFLICT')) throw Error('資料已在另一個裝置更新，請重新整理後再修改。');
  if(error.message?.includes('Invalid login credentials')) throw Error('Email 或密碼不正確。');
  if(error.message?.includes('Email not confirmed')) throw Error('請先開啟驗證信確認 Email，再登入。');
  throw Error(error.message || '雲端連線失敗，請稍後重試。');
}
export async function cloudApi(path,method,body) {
  const supabase=await client();
  if(path==='/api/bootstrap') {
    try{const result=await loadCloudSession(supabase,async session=>{
      // Using the confirmed session token directly avoids the SDK auth lock serializing this read.
      const url=new URL('/rest/v1/planner_states',cloudConfig.url);url.search=new URLSearchParams({select:'state,revision',user_id:'eq.'+session.user.id,limit:'1'}).toString();
      const response=await boundedFetch(url,{headers:{apikey:cloudConfig.publishableKey,Authorization:'Bearer '+session.access_token},cache:'no-store'});
      const records=await response.json();if(!response.ok)throw Error(records.message||'無法讀取雲端課表。');
      if(!Array.isArray(records))throw Error('雲端資料回應格式無效。');return records[0];
    });return result.user?{...result,state:result.state||emptyState()}:result;}catch(error){check(error);}
  }
  if(path==='/api/auth/me') {
    const {data,error}=await supabase.auth.getSession();check(error);
    if(!data.session) return {user:null};
    const result=await supabase.auth.getUser();check(result.error);
    return {user:result.data.user};
  }
  if(path==='/api/auth/logout') {check((await supabase.auth.signOut()).error);return {};}
  if(path==='/api/auth/login' || path==='/api/auth/register') {
    const result=path.endsWith('register') ? await supabase.auth.signUp({...body,options:{emailRedirectTo:location.origin+'/semester-planner/'}}) : await supabase.auth.signInWithPassword(body);
    check(result.error);
    return {user:result.data.user,confirmationRequired:!result.data.session};
  }
  if(path==='/api/state') {
    const sessionResult=await supabase.auth.getSession();check(sessionResult.error);
    const data={user:sessionResult.data.session?.user};
    if(!data.user) throw Error('請重新登入。');
    if(method==='GET') {
      const result=await supabase.from('planner_states').select('state,revision').eq('user_id',data.user.id).maybeSingle();check(result.error);
      return {state:result.data ? validateState(result.data.state) : emptyState(),revision:result.data?.revision || 0,userId:data.user.id};
    }
    if(body.userId!==data.user.id) throw Error('登入帳號已改變，請重新整理。');
    const result=await supabase.rpc('save_planner',{new_state:validateState(body.state),expected_revision:body.revision});check(result.error);
    return {revision:result.data};
  }
  throw Error('不支援的雲端操作。');
}
