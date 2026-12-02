import { href, parseRoute } from './useHashRoute';

describe('routes', () => {
  it.each([
    ['', { name: 'home', view: 'list' }],
    [href.homeView('map'), { name: 'home', view: 'map' }],
    [href.categoryView('work', 'tree'), { name: 'category', categoryId: 'work', view: 'tree' }],
    [href.goal('g 1'), { name: 'goal', goalId: 'g 1', view: 'list', focusTaskId: null }],
    [href.goalView('g1', 'map'), { name: 'goal', goalId: 'g1', view: 'map', focusTaskId: null }],
    [href.task('g1', 't1'), { name: 'goal', goalId: 'g1', view: 'list', focusTaskId: 't1' }],
    [href.taskScreen('g1', 't1'), { name: 'task', goalId: 'g1', taskId: 't1' }],
    [href.calendar, { name: 'calendar' }],
  ])('%s', (hash, route) => expect(parseRoute(hash)).toEqual(route));
  it('friends tabs and shared goals', () => {
    expect(parseRoute('#friends')).toEqual({ name: 'friends', tab: 'people' });
    expect(parseRoute('#friends/feed')).toEqual({ name: 'friends', tab: 'feed' });
    expect(parseRoute(href.friends('shared'))).toEqual({ name: 'friends', tab: 'shared' });
    expect(parseRoute(href.shared('g 1'))).toEqual({ name: 'shared', goalId: 'g 1' });
  });
});
