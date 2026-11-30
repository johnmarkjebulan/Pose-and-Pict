// Never automatically repeat mutations: their outcome can be uncertain after network failure.
export async function withReadDeadline(task, ms=30000){
  const controller=new AbortController();
  let timer;
  try {
    return await Promise.race([Promise.resolve().then(()=>task(controller.signal)),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Object.assign(new Error('Request timed out. Refresh and try again.'),{name:'ReadTimeout'}));},ms);})]);
  } finally {clearTimeout(timer);}
}
