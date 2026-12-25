// Статика конструктора: отдаём собранные файлы из dist.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
