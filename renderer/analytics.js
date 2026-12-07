export const title = ['Аналитика', 'Выручка, заказы и склад'];
export function mount(box) {
  box.innerHTML = '<div class="card"><div class="empty"><div class="big">📈</div><b>Раздел готовится</b><span>Графики выручки и заказов появятся в следующем обновлении программы.</span></div></div>';
  return () => {};
}
