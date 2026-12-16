// @js-check
import { test, expect } from '@playwright/test';


test('Creating account', async ({page}) => {
    const email = `test-${Date.now()}@testmail.com`;
    const password = 'Password123';

    await page.goto('http://localhost:3000/#/');
    // assert the web page name
    await expect(page).toHaveTitle(/.*Juice Shop/);
    
    await page.getByRole('button', { name: 'Close Welcome Banner' }).click();
    await page.getByRole("button", {name:"Account"}).click();
    await page.getByRole('menuitem', { name: 'Go to login page' }).click();

    await page.getByRole('link', {name: 'Not yet a customer?'}).click();
    await page.getByLabel('Email address field').fill(email);
    await page.getByLabel('Field for the password').fill(password);
    await page.getByLabel('Field to confirm the password').fill(password);
    await page.getByLabel('Selection list for the security question').click()
    await page.getByRole('option',{name:'Name of your favorite pet?'}).click();
    await page.getByLabel('Field for the answer to the security question').fill('dog');
    await page.getByRole('button', {name: 'Button to complete the registration'}).click();
    await expect(page.getByText('Registration completed')).toBeVisible();
    // login using created account
    await page.getByRole('textbox', { name: 'Text field for the login email' }).fill(email);
    await page.getByRole('textbox', { name: 'Text field for the login password' }).fill(password);
    await page.getByRole('button', { name: 'Login', exact: true }).click();

});

test('Access Control Test', async ({request}) => {
    test.fail();
    const user = await registerAndLogin(request);
    const res = await request.get('http://localhost:3000/rest/basket/1',{
        headers: {Authorization: `Bearer ${(await user).token}`}
    });
    expect(res.status()).toBe(401);

});

test('SQL Injection Test', async ({request}) => {
    test.fail();
    const res = await request.post('http://localhost:3000/rest/user/login',{
        data: {
            email: "'OR true--",
            password: 'Password'

        }
    })
    
    expect(res.status()).toBe(401);
});

test('Error Handling Test', async ({request}) => {
    test.fail();
    const res = await request.post('http://localhost:3000/rest/user/login',{
        data: {
            email: "'",
            password: 'Password'

        }
    })
    const bodyText = await res.text();   // the response's body, as a plain string
    expectnoInternalLeak(bodyText);
});


test('DOM XSS Test',async ({page}) => {
    test.fail();
    page.on('dialog', dialog => dialog.dismiss());
    const payload = '<iframe src="javascript:alert(`xss`)">';
    await page.goto('http://localhost:3000/#/search?q=' + encodeURIComponent(payload));
    await expect(page.locator('#searchValue')).toBeVisible();          // wait for the result to render
    await expect(page.locator('#searchValue iframe')).toHaveCount(0);  // secure: no live iframe injected
})

test('Broken Authentication Test',async ({request}) => {

    test.fail();
    let res;
    for (let i = 0; i < 6; i++){
        res = await request.post('http://localhost:3000/rest/user/login', {data:{
        email: "admin@juice-sh.op",
        password: "admin1234"
        }});
        console.log(res.status());
    }
    expect(res.status()).toBe(429);
});



async function registerAndLogin(request) {
    
    const email = `test-${Date.now()}@testmail.com`;
    const password = 'Password123';

    await request.post('http://localhost:3000/api/Users/',{
        data: {
            email,
            password,
            passwordRepeat: password,
            securityAnswer: "dog",
            securityQuestion: { id: 7, question: 'Name of your favorite pet?' }
        }
    })

    const res = await request.post('http://localhost:3000/rest/user/login',{
        data: {
            email,
            password
        }
    })
    const body = await res.json();

    return {email, password, token: body.authentication.token, bid: body.authentication.bid };
}

function expectnoInternalLeak(bodyText) {
    //console.log(bodyText);
    expect(bodyText).not.toMatch(/\n\s+at\s/);
    expect(bodyText).not.toContain('node_modules');
    expect(bodyText).not.toContain('"stack"');
}