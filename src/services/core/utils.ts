import moment from 'moment';
import {DATE_FORMAT} from '../../const';

/**
 * TypeScript's definition for Object.entries loses key type info by returning them all as Strings
 * entries Returns an array of key/values of the enumerable properties of an object
 */
function entries<T>(o: T): [keyof T, T[keyof T]][] {
  //@ts-ignore "No overload matches this call" on o
  return Object.entries(o) as unknown as [keyof T, T[keyof T]][];
}

export type DateRange = {
  start: string,
  end: string,
}

export type findDateRangeIntersectionProps = {
  range1: DateRange,
  range2: DateRange, 
};

function parseDateString(dateString: string):moment.Moment {
  return moment(dateString, DATE_FORMAT, true);
}

function isValidDate(dateString: string):boolean {
  return parseDateString(dateString).isValid();
}

function findDateRangeIntersection(props:findDateRangeIntersectionProps): Array<string> {
  const { range1, range2 } = props;
  const range1IsValid = isValidDate(range1.start) && isValidDate(range1.end);
  if(!range1IsValid) {
    throw new Error(`range1 dates should match "${DATE_FORMAT}", got ${JSON.stringify(range1)}`);
  }
  const range2IsValid = isValidDate(range2.start) && isValidDate(range2.end);
  if(!range2IsValid) {
    throw new Error(`range2 dates should match "${DATE_FORMAT}", got ${JSON.stringify(range2)}`);
  }
  
  const latestStart = moment.max(
    parseDateString(range1.start), 
    parseDateString(range2.start)
  );
  const earliestEnd = moment.min(
    parseDateString(range1.end),
    parseDateString(range2.end)
  );

  const intersectingDates: Array<string> = [];

  if (latestStart.isBefore(earliestEnd) || latestStart.isSame(earliestEnd)) {
		let currentDate = latestStart.clone();
		while (currentDate.isBefore(earliestEnd) || currentDate.isSame(earliestEnd)) {
				intersectingDates.push(currentDate.format(DATE_FORMAT));
				currentDate.add(1, 'days');
		}
  }
	return intersectingDates;
}

export type getDateBasedIndexProps = {
  startDate: string;
  indexDate: string;
};

// returns the difference between dates as a 0-based index
function getDateBasedIndex(props: getDateBasedIndexProps): number {
  const { startDate, indexDate } = props;
  const start = moment(startDate);
  const index = moment(indexDate);
  const difference = index.diff(start, 'days');
  return difference;
}

export { 
	entries,
  getDateBasedIndex,
	findDateRangeIntersection,
};
