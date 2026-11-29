// Start the protected read alongside remote identity verification, but reveal neither until both pass.
export async function loadCloudSession(supabase,readRecord) {
 const session=await supabase.auth.getSession();
 if(session.error)throw session.error;
 if(!session.data.session)return {user:null};
 const id=session.data.session.user.id;
 const [identity,record]=await Promise.all([
  supabase.auth.getUser(),
  readRecord(session.data.session),
 ]);
 if(identity.error)throw identity.error;
 if(!identity.data.user||identity.data.user.id!==id)throw Error('登入帳號已改變，請重新整理。');
 return {user:identity.data.user,state:record?.state,revision:record?.revision||0,userId:id};
}
