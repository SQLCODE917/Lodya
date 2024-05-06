import { findDateRangeIntersection } from './utils';

describe("Utils", () => {
  describe("findDateRangeIntersection", () => {
    const rangeRelations = [{
      name: "After",
      range1: { start: "2012-01-01", end: "2012-01-02" },
      range2: { start: "2012-01-03", end: "2012-01-04" },
      expected: []
    },{
      name: "Start touching",
      range1: { start: "2012-01-01", end: "2012-01-02" },
      range2: { start: "2012-01-02", end: "2012-01-03" },
      expected: [ "2012-01-02" ]
    },{
      name: "Start inside",
      range1: { start: "2012-01-01", end: "2012-01-03" },
      range2: { start: "2012-01-02", end: "2012-01-04" },
      expected: ["2012-01-02", "2012-01-03"]
    },{
      name: "Inside start touching",
      range1: { start: "2012-01-01", end: "2012-01-03" },
      range2: { start: "2012-01-01", end: "2012-01-02" },
      expected: ["2012-01-01", "2012-01-02"]
    },{
      name: "Enclosing start touching",
      range1: { start: "2012-01-01", end: "2012-01-02" },
      range2: { start: "2012-01-01", end: "2012-01-03" },
      expected: ["2012-01-01", "2012-01-02"]
    },{
      name: "Enclosing",
      range1: { start: "2012-01-02", end: "2012-01-03" },
      range2: { start: "2012-01-01", end: "2012-01-04" },
      expected: ["2012-01-02", "2012-01-03"]
    },{
      name: "Enclosing end touching",
      range1: { start: "2012-01-02", end: "2012-01-03" },
      range2: { start: "2012-01-01", end: "2012-01-03" },
      expected: ["2012-01-02", "2012-01-03"]
    },{
      name: "Exact match",
      range1: { start: "2012-01-02", end: "2012-01-03" },
      range2: { start: "2012-01-02", end: "2012-01-03" },
      expected: ["2012-01-02", "2012-01-03"]
    },{
      name: "Inside",
      range1: { start: "2012-01-01", end: "2012-01-04" },
      range2: { start: "2012-01-02", end: "2012-01-03" },
      expected: ["2012-01-02", "2012-01-03"]
    },{
      name: "Inside end touching",
      range1: { start: "2012-01-01", end: "2012-01-03" },
      range2: { start: "2012-01-02", end: "2012-01-03" },
      expected: ["2012-01-02", "2012-01-03"]
    },{
      name: "End Inside",
      range1: { start: "2012-01-02", end: "2012-01-05" },
      range2: { start: "2012-01-01", end: "2012-01-03" },
      expected: ["2012-01-02", "2012-01-03"]
    },{
      name: "End Touching",
      range1: { start: "2012-01-03", end: "2012-01-05" },
      range2: { start: "2012-01-01", end: "2012-01-03" },
      expected: ["2012-01-03"]
    },{
      name: "Before",
      range1: { start: "2012-01-03", end: "2012-01-05" },
      range2: { start: "2012-01-01", end: "2012-01-02" },
      expected: []
    }];
    it('should get the array of date strings in the correct format', () => {
      rangeRelations.forEach(({name, range1, range2, expected}) => {
        const actual = findDateRangeIntersection({ range1, range2 });
        const errorMessage = `findDateRangeIntersection failed for ${name}, expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`;
        expect(actual).toStrictEqual(expected);
      });
    });

    it('should error out on bad date strings in range1', () => {
      const range1 = { start: "2012-01", end: "2012-01-03" };
      const range2 = { start: "2012-01-01", end: "2012-01-02" };
      expect(() => {
        findDateRangeIntersection({ range1, range2 });
      }).toThrow('range1 dates should match "YYYY-MM-DD", got {"start":"2012-01","end":"2012-01-03"}');
    });
    it('should error out on bad date strings in range2', () => {
      const range1 = { start: "2012-01-01", end: "2012-01-03" };
      const range2 = { start: "2012-01", end: "2012-01-03" };
      expect(() => {
        findDateRangeIntersection({ range1, range2 });
      }).toThrow('range2 dates should match "YYYY-MM-DD", got {"start":"2012-01","end":"2012-01-03"}');
    });
  });
});
