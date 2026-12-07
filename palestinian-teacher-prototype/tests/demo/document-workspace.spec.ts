import {test,expect} from '@playwright/test';import {execFileSync} from 'node:child_process';
test('WYSIWYG edits, history, restore, duplicate, readiness and PDF persist without providers',async({page},info)=>{
 page.on('pageerror',e=>console.log('BROWSER ERROR',e.message));page.on('console',m=>{if(m.type()==='error')console.log('BROWSER CONSOLE',m.text().slice(0,1500));});
 let providers=0;await page.route('**/*',r=>{const u=new URL(r.request().url());if(!['127.0.0.1','localhost'].includes(u.hostname)||/\/api\/.*(generate|regenerate)/.test(u.pathname)){providers++;return r.abort();}return r.continue();});
 await page.request.post('/api/local/session',{headers:{Origin:'http://127.0.0.1:5261'},data:{}});
 const docs=await (await page.request.get('/api/grounding/artifacts')).json(),a=docs.find((a:any)=>a.type==='exam');await page.goto('/app?review='+a.id);
 const paper=page.locator('.document-editing-workspace .a4-preview-source');const text=paper.locator('[data-edit-field="prompt"]').first();await expect(text).toHaveAttribute('contenteditable','plaintext-only');
 const wording=a.questions[0].prompt+' اشرح بإيجاز.';await text.fill(wording);await page.getByRole('heading',{name:'المستند — مساحة التحرير والطباعة'}).click();
 let h=await (await page.request.get(`/api/grounding/artifacts/${a.id}/history`)).json();const baseVersion=h.versions.at(-1).number;const baseQuestions=h.versions[0].snapshot.questions.length;
 const save=async()=>{const done=page.waitForResponse(r=>r.url().includes('/history')&&r.request().method()==='POST');await page.getByRole('button',{name:'حفظ كمسودة',exact:true}).click();expect((await done).ok()).toBe(true);};
 await save();h=await (await page.request.get(`/api/grounding/artifacts/${a.id}/history`)).json();expect(h.versions.at(-1).snapshot.questions[0].prompt).toBe(wording);expect(h.versions.at(-1).number).toBe(baseVersion+1);expect(h.versions.at(-1).snapshot.generationMeta.quality).toBeTruthy();
 await page.getByRole('button',{name:'تكرار السؤال',exact:true}).click();await save();h=await (await page.request.get(`/api/grounding/artifacts/${a.id}/history`)).json();expect(h.versions.at(-1).snapshot.questions.length).toBe(baseQuestions+1);expect(h.versions.at(-1).snapshot.questions[1].sourceEvidence).toEqual(h.versions.at(-1).snapshot.questions[0].sourceEvidence);
 await expect(page.getByRole('button',{name:'طباعة',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'إضافة سؤال يدوي',exact:true}).click();const manual=paper.locator('[data-edit-field="prompt"]').filter({hasText:/^$/});await expect(manual).toHaveCount(1);await manual.fill('سؤال يكتبه المعلم اعتمادا على المصدر المحدد');await page.getByRole('heading',{name:'المستند — مساحة التحرير والطباعة'}).click();await save();
 h=await (await page.request.get(`/api/grounding/artifacts/${a.id}/history`)).json();expect(h.versions.at(-1).snapshot.questions.length).toBe(baseQuestions+2);
 // Restore through the same owner-isolated history API used by the UI.
 const restored=await page.request.post(`/api/grounding/artifacts/${a.id}/history`,{headers:{Origin:'http://127.0.0.1:5261'},data:{action:'restore',version:baseVersion,expectedVersion:h.versions.at(-1).number}});expect(restored.ok()).toBe(true);
 await page.reload();await expect(paper.locator('[data-edit-field="prompt"]').first()).toHaveText(a.questions[0].prompt);await expect(paper.locator('[data-question-id]')).toHaveCount(baseQuestions);
 const duplicated=page.waitForResponse(r=>r.url().includes('/history')&&r.request().method()==='POST');await page.getByRole('button',{name:'إنشاء نسخة',exact:true}).click();expect((await duplicated).ok()).toBe(true);await page.getByRole('dialog').getByRole('button',{name:/إغلاق|العودة/}).last().click();
 const nextDocs=await (await page.request.get('/api/grounding/artifacts')).json();expect(nextDocs.length).toBeGreaterThan(docs.length);
 await page.getByRole('button',{name:'اعتماد نهائي',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByRole('checkbox').nth(0).check();await dialog.getByRole('checkbox').nth(1).check();await dialog.getByRole('checkbox').nth(2).check();
 const approved=page.waitForResponse(r=>r.url().includes('/history')&&r.request().method()==='POST');await dialog.getByRole('button',{name:'تحقق واعتمد نسخة نهائية للطباعة'}).click();expect((await approved).ok()).toBe(true);await expect(dialog).toHaveCount(0);
 await expect(page.getByRole('button',{name:'طباعة',exact:true})).toBeEnabled();await page.getByRole('button',{name:'معاينة بدون أدوات تعديل',exact:true}).click();await expect(paper.locator('[contenteditable]')).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath('workspace.png'),fullPage:true});
 if(info.project.name==='desktop'){await page.emulateMedia({media:'print'});const pdf=info.outputPath('workspace.pdf');await page.pdf({path:pdf,format:'A4',preferCSSPageSize:true});const printed=execFileSync('pdftotext',['-layout',pdf,'-'],{encoding:'utf8'});expect(printed).not.toContain('حفظ كمسودة');expect(printed).not.toContain('إضافة سؤال يدوي');expect(printed).not.toContain('اكتب النص هنا');}
 expect(providers).toBe(0);
});
