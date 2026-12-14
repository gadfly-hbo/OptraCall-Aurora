// Display only. All reads and writes still use the complete scoped reference.
export function knowledgeCode(id:string){
 return 'K-'+(id.slice(0,6)+id.slice(-6)).toUpperCase();
}
