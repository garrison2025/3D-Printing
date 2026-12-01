import test from 'node:test';
import assert from 'node:assert/strict';
import {allowedByRobots,SEARCH_BOTS,USER_BOTS} from '../scripts/robots-policy.mjs';
test('explicit search-bot group overrides wildcard allow',()=>{
 const text='User-agent: *\nAllow: /\nUser-agent: OAI-SearchBot\nDisallow: /\n';
 assert.equal(allowedByRobots(text,'OAI-SearchBot','/'),false);
 assert.equal(allowedByRobots(text,'Googlebot','/'),true);
});
test('training restrictions are not mistaken for search restrictions',()=>{
 const text='User-agent: *\nAllow: /\nUser-agent: GPTBot\nDisallow: /\n';
 for(const agent of [...SEARCH_BOTS,...USER_BOTS])assert.equal(allowedByRobots(text,agent,'/calculation-methodology/'),true);
 assert.equal(allowedByRobots(text,'GPTBot','/'),false);
});
test('longest matching path wins; equal length allow wins; end anchor and wildcard supported',()=>{
 const text='User-agent: *\nDisallow: /tools/\nAllow: /tools/public/\nDisallow: /private*\nAllow: /private/public$\nDisallow: /same\nAllow: /same\n';
 assert.equal(allowedByRobots(text,'Googlebot','/tools/hidden/'),false);
 assert.equal(allowedByRobots(text,'Googlebot','/tools/public/'),true);
 assert.equal(allowedByRobots(text,'Googlebot','/private/public'),true);
 assert.equal(allowedByRobots(text,'Googlebot','/private/public/sub'),false);
 assert.equal(allowedByRobots(text,'Googlebot','/same'),true);
});
test('repeated specific groups combine and match case-insensitively',()=>{
 const text='User-agent: Bingbot\nDisallow: /\nUser-agent: bingbot\nAllow: /filament-cost-calculator/\n';
 assert.equal(allowedByRobots(text,'Bingbot','/'),false);
 assert.equal(allowedByRobots(text,'Bingbot','/filament-cost-calculator/'),true);
});

test('empty disallow ends the group but does not restrict access',()=>{
 const text='User-agent: Googlebot\nDisallow:\nUser-agent: GPTBot\nDisallow: /\n';
 assert.equal(allowedByRobots(text,'Googlebot','/'),true);
 assert.equal(allowedByRobots(text,'GPTBot','/'),false);
});
