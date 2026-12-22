import {test,expect} from '@playwright/test';

test.use({baseURL:'http://127.0.0.1:5271',storageState:{cookies:[],origins:[]}});

test('Practical Training DRAFT approval persists the exact version as FINAL',async({page})=>{
 await page.request.post('/__test/reset');
 const external:string[]=[];await page.route('**/*',route=>{const url=new URL(route.request().url());if(!['localhost','127.0.0.1'].includes(url.hostname)){external.push(url.href);return route.abort();}return route.continue();});
 await page.goto('/app');await page.getByRole('button',{name:'المتابعة بالحساب المحلي'}).click();await expect(page).toHaveURL(/onboarding/u);
 await page.getByRole('button',{name:'الصف الحادي عشر',exact:true}).click();await page.getByRole('button',{name:'متابعة',exact:true}).click();
 await page.getByRole('button',{name:'صناعي',exact:true}).click();await page.getByRole('button',{name:'تطبيقات الهواتف الذكية',exact:true}).click();await page.getByRole('button',{name:'متابعة',exact:true}).click();
 const subjects=page.getByRole('group',{name:'المواد',exact:true});await subjects.getByRole('button',{name:'تطبيقات الهواتف الذكية',exact:true}).click();await subjects.getByRole('button',{name:'التدريب العملي',exact:true}).click();await page.getByRole('button',{name:'متابعة',exact:true}).click();await page.getByRole('button',{name:'ابدأ الآن',exact:true}).click();await expect(page).toHaveURL(/\/app$/u);
 const seeded=await page.request.post('/__test/seed-practical-approval');expect(seeded.ok()).toBe(true);const {id}=await seeded.json();
 await page.goto(`/app?review=${id}`);await expect(page.locator('.source-document-workspace .context-title')).toBeVisible();
 await expect(page.getByText('HUMAN_REVIEW_REQUIRED',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'اعتماد نهائي',exact:true}).click();const dialog=page.getByRole('dialog',{name:'اعتماد النسخة النهائية'});
 const approve=dialog.getByRole('button',{name:'تحقق واعتمد نسخة نهائية للطباعة',exact:true});await expect(approve).toBeDisabled();await expect(dialog.getByRole('status').filter({hasText:'لتفعيل الاعتماد'})).toContainText('مراجعة الإجابات ومعايير التصحيح');
 const api=page.waitForResponse(response=>response.url().includes(`/api/grounding/artifacts/${id}/history`)&&response.request().method()==='POST');
 for(const name of ['راجعت الإجابات ومعايير التصحيح','راجعت المحتوى وصفحات المصدر','راجعت ملاحظات الجودة'])await dialog.getByRole('checkbox',{name,exact:true}).check();
 await expect(approve).toBeEnabled();await approve.click();
 const response=await api,request=response.request().postDataJSON();
 expect(request).toMatchObject({action:'finalize',expectedVersion:1,printApproval:{answersReviewed:true,groundingReviewed:true,warningsReviewed:true},approval:{version:1,fingerprint:request.printApproval.baseFingerprint}});
 expect(response.status()).toBe(200);const result=await response.json();
 expect(result.artifact.generationMeta).toMatchObject({artifactState:'FINAL',reviewStatus:'APPROVED'});
 expect(result.artifact.generationMeta.finalApproval.version).toBe(1);expect(result.artifact.generationMeta.finalApproval.fingerprint).toBe(result.history.reviews[0].fingerprint);
 expect(result.history.versions).toHaveLength(2);expect(result.history.versions[0].kind).toBe('GENERATED');expect(result.history.versions[0].snapshot.generationMeta.artifactState).toBe('DRAFT');expect(result.history.versions.at(-1).kind).toBe('FINAL');
 await expect(page.getByText('معتمد',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'اعتماد نهائي',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'تنزيل PDF',exact:true})).toBeEnabled();
 await page.reload();await expect(page.getByText('معتمد',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'اعتماد نهائي',exact:true})).toHaveCount(0);
 // The approval response proves immutable DRAFT history and one matching review; the
 // reload above verifies the persisted FINAL state through the normal teacher UI.
 expect(result.history.versions).toHaveLength(2);expect(result.history.versions[0].snapshot.generationMeta.artifactState).toBe('DRAFT');expect(result.history.reviews.filter((review:any)=>review.version===1&&review.fingerprint===result.artifact.generationMeta.finalApproval.fingerprint&&review.decision==='READY')).toHaveLength(1);
 const stats=await (await page.request.get('/__test/stats')).json();expect(stats.terra).toEqual([]);expect(stats.luna).toEqual([]);expect(external).toEqual([]);
});
