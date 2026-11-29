import { validateState } from "./core.js";
import {cloudEnabled,cloudApi} from './cloud.js';
import {boundedFetch} from './network.js';
export async function api(path, method = "GET", body) {
  if(cloudEnabled) return cloudApi(path,method,body);
  const response = await boundedFetch(path, {
    method,
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(data.error || "無法連線至伺服器。"), {
      status: response.status,
    });
  return data;
}
export function createAccountRepository() {
  let revision = 0;
  let userId = null;
  return {
    async loadSession() {
      if(!cloudEnabled){const result=await api('/api/auth/me');return result.user?{user:result.user,state:await this.load()}:{user:null};}
      const data=await api('/api/bootstrap');
      if(!data.user)return {user:null};
      const state=validateState(data.state);
      revision=data.revision;userId=data.userId;
      return {user:data.user,state};
    },
    async load() {
      const data = await api("/api/state");
      revision = data.revision;
      userId = data.userId;
      return validateState(data.state);
    },
    async save(state) {
      const data = await api("/api/state", "PUT", {
        state: validateState(state),
        revision,
        userId,
      });
      revision = data.revision;
    },
    export(state) {
      return JSON.stringify(validateState(state), null, 2);
    },
    import(raw) {
      if (raw.length > 5000000) throw Error("備份不可超過 5 MB。");
      return validateState(JSON.parse(raw));
    },
  };
}
