// Shown when a view module is missing or crashed.
import { empty, button } from '../core/ui.js';

export default {
  render(root, params, ctx, { error = false } = {}) {
    root.append(empty({
      icon: error ? 'trap' : 'road',
      title: error ? 'Something went wrong' : 'Coming soon',
      body: error ? 'This screen could not be shown. Your progress is safe.' : 'This part of the road is still being built.',
      action: { label: 'Back to home', href: '#/home' },
    }));
    if (ctx.route === 'stats') root.append(button('Settings', { icon: 'settings', href: '#/settings', block: true }));
  },
};
