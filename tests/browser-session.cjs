async function openBrowser(puppeteer,launchOptions){
  const browserURL=process.env.MACROPAD_BROWSER_URL;
  if(!browserURL)return puppeteer.launch(launchOptions);
  const browser=await puppeteer.connect({browserURL,defaultViewport:{width:1280,height:900}});
  browser.close=async()=>browser.disconnect();
  return browser;
}
module.exports={openBrowser};
