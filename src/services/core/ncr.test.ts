import { getAllCombinations } from './ncr';

describe('nCr', () => {
  describe('getAllCombinations', () => {
    it('returns combinations, not permutations', () => {
      const actual = getAllCombinations({
        array: [1,2,3,4], 
        length: 3
      });
      const expected = [
        [1,2,3],
        [1,2,4],
        [1,3,4],
        [2,3,4]
      ];
      expect(actual).toEqual(expected);
    });
  });
});
