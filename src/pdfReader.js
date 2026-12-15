
import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
GlobalWorkerOptions.workerSrc=workerUrl;
export async function extractPages(bytes){
  const pdf=await getDocument({data:new Uint8Array(bytes),isEvalSupported:false}).promise;
  try{
    if(pdf.numPages>50)throw Error('PDF acima de 50 páginas.');
    const pages=[];
    for(let i=1;i<=pdf.numPages;i++){
      const page=await pdf.getPage(i),content=await page.getTextContent();
      const groups=[];
      for(const item of content.items){
        if(!item.str?.trim())continue;
        const y=item.transform[5],x=item.transform[4];
        let line=groups.find(g=>Math.abs(g.y-y)<2.5);
        if(!line){line={y,items:[]};groups.push(line);}
        line.items.push({x,str:item.str});
      }
      pages.push(groups.sort((a,b)=>b.y-a.y).map(g=>g.items.sort((a,b)=>a.x-b.x).map(x=>x.str).join(' ').trim()).join('\n'));
    }
    return pages;
  }finally{await pdf.destroy();}
}
