import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests/browser',workers:1,timeout:30000,
  use:{baseURL:'http://127.0.0.1:4174',headless:true,launchOptions:{executablePath:process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe'}},
  webServer:{command:'npm start',url:'http://127.0.0.1:4174',reuseExistingServer:false,timeout:10000}
});
