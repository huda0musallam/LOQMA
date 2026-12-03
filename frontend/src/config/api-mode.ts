export type ApiMode='api'|'mock';
export function getApiMode():ApiMode{return process.env.NEXT_PUBLIC_API_MODE==='api'?'api':'mock';}
export function isMockMode(){return getApiMode()==='mock';}
