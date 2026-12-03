export type ApiMode='api'|'mock';
export function getApiMode():ApiMode{return process.env.NEXT_PUBLIC_API_MODE==='mock'?'mock':'api';}
export function isMockMode(){return getApiMode()==='mock';}
