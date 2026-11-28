import { definePolicy } from '../src/index.js';

const issueArgs = { get_issue: { id: 101 }, close_issue: { id: 101 }, delete_issue: { id: 101 } };
export const policy = definePolicy({ roles: {
  viewer: { canList: ['list_issues', 'get_issue'], canCall: ['list_issues', 'get_issue'], denied: ['close_issue', 'delete_issue'], sampleArgs: issueArgs },
  maintainer: { canList: ['list_issues', 'get_issue', 'close_issue'], canCall: ['list_issues', 'get_issue', 'close_issue'], denied: ['delete_issue'], sampleArgs: issueArgs },
  admin: { canList: ['list_issues', 'get_issue', 'close_issue', 'delete_issue'], canCall: ['list_issues', 'get_issue', 'close_issue', 'delete_issue'], denied: [], sampleArgs: issueArgs },
} });
