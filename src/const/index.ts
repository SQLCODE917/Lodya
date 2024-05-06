import moment from 'moment';

export const PLAN_FROM = "2024-02-11";
export const PLAN_TO = "2024-02-15";
export const DATE_FORMAT:string = "YYYY-MM-DD";
export const TODAYS_DATE:string = moment().format(DATE_FORMAT);
export const THIRTY_DAYS_FROM_NOW:string = moment(TODAYS_DATE).add(30, 'days').format(DATE_FORMAT);
export const CUSTOMER_STARTING_TODAY_ID:string = "CUSTOMER_STARTING_TODAY_ID";
export const CUSTOMER_STARTING_TODAY_NAME:string = "CUSTOMER_STARTING_TODAY_NAME";
export const DIET_STARTING_TODAY_ID:string = "DIET_STARTING_TODAY_ID";
