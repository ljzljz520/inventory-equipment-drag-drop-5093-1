import { $, $$ } from './ui-common.js';
import { renderBackpack } from './screens/backpack.js';
import { renderPreview } from './screens/preview.js';
import { renderWorkshop } from './screens/workshop.js';
import { renderOpening } from './screens/opening.js';

const routes = {
  '#/backpack': { title: '背包装备拖放', render: renderBackpack },
  '#/preview': { title: '游戏界面试映台', render: renderPreview },
  '#/workshop': { title: '早餐工坊', render: renderWorkshop },
  '#/opening': { title: '开场样本', render: renderOpening },
};

function router() {
  const hash = location.hash || '#/backpack';
  const route = routes[hash] ?? routes['#/backpack'];
  $('#page-title').textContent = route.title;
  $$('.nav-link').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === hash));
  const root = $('#screen-root');
  root.innerHTML = '';
  route.render(root);
}

window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', router);
