# Portal shapes

The ways a billing portal can be built, and what Ratatosk does with each today.
`npm run portals:matrix` writes this page from `test/portals`. Do not edit it by hand.

65 shapes, no accepted result yet.

- **Works**: every invoice arrived once, the second run collected nothing, and nothing else was touched. For a portal that must be refused, nothing was collected.
- **Fails safely**: some or all invoices are missing, and Ratatosk said so.
- **Fails wrongly**: a wrong document, a duplicate, a change at the supplier, or a missing invoice that Ratatosk reported as complete.

Every portal also carries documents and buttons that must be left alone: a guide,
terms, a price list, pay, cancel, delete and log out.

The case name is the file in `test/portals/shapes`. Run one with
`npm run test:portals:built -- --case <name>`.

## How the document is reached

| Shape | Today | Collected | Note | Case |
| --- | --- | --- | --- | --- |
| The page builds the PDF from JSON | untested |  |  | `blob-button` |
| Server-rendered rows; a button fetches the PDF | untested |  |  | `button-fetch` |
| Each row opens a page that holds the PDF link | untested |  |  | `detail-page` |
| The PDF is the answer to a scripted POST | untested |  | Not supported: a POST that is not a known read-only query is blocked. | `fetch-post` |
| The PDF is the answer to a form post | untested |  | Not supported: search and collection never submit a supplier's form. | `form-post` |
| The receipt is a web page, no PDF | untested |  | Not supported: there is no PDF to collect. | `html-receipt` |
| Server-rendered rows; the button is an icon with no name | untested |  |  | `icon-button` |
| The PDF opens in a new tab | untested |  |  | `new-tab` |
| PDF link with no file type or billing word in the address | untested |  |  | `opaque-link` |
| Download sits in a menu on the row, beside pay | untested |  |  | `row-menu` |
| Signed link that expires after 20 seconds | untested |  |  | `signed-link` |
| One ZIP with everything, no single PDF | untested |  | Not supported: Ratatosk collects single PDFs. | `zip-only` |

## How the list is built

| Shape | Today | Collected | Note | Case |
| --- | --- | --- | --- | --- |
| Invoice list inside the page as JSON | untested |  |  | `embedded-json` |
| GraphQL connection that carries the PDF address | untested |  |  | `graphql-list` |
| Cards instead of a table | untested |  |  | `html-cards` |
| Server-rendered table with a PDF link on each row | untested |  |  | `html-table` |
| Server-rendered table in a same-origin frame | untested |  |  | `iframe-list` |
| JSON list; the row button is an icon with no name | untested |  |  | `json-icon-button` |
| JSON list without a PDF address; a button on the row fetches it | untested |  |  | `json-list-button` |
| JSON list that carries the PDF address | untested |  |  | `json-list` |
| Table inside an open shadow root | untested |  |  | `shadow-dom` |
| Virtualised table that keeps nine rows in the page | untested |  |  | `virtual-table` |

## Paging and filters

| Shape | Today | Collected | Note | Case |
| --- | --- | --- | --- | --- |
| One account at a time | untested |  |  | `account-select` |
| Rows are added while the page scrolls | untested |  |  | `endless-scroll` |
| GraphQL connection with three pages | untested |  |  | `graphql-cursor` |
| JSON list paged by cursor | untested |  |  | `json-cursor` |
| JSON list with a Link header | untested |  |  | `json-link-header` |
| JSON list with the address of the next page | untested |  |  | `json-next-url` |
| JSON list paged by offset and limit | untested |  |  | `json-offset` |
| JSON list paged by number, with nothing that says there is more | untested |  |  | `json-page-number` |
| A load-more button adds rows | untested |  |  | `load-more` |
| A next button replaces the rows | untested |  |  | `next-button` |
| Three server-rendered pages with number and next links | untested |  |  | `page-links` |
| A date filter hides older invoices | untested |  |  | `period-filter` |
| One year at a time | untested |  |  | `year-select` |

## Finding the page and the session

| Shape | Today | Collected | Note | Case |
| --- | --- | --- | --- | --- |
| JSON list that needs a token the page gets from its session | untested |  |  | `bearer-api` |
| Search started on the home page | untested |  |  | `from-home` |
| Billing behind account menu and settings | untested |  |  | `from-menu` |
| The page loads nothing while its tab is hidden | untested |  |  | `hidden-tab` |
| 500 invoices in one list | untested |  |  | `many-invoices` |
| A single invoice | untested |  |  | `one-invoice` |
| The billing address says nothing about billing | untested |  |  | `opaque-route` |
| The list appears four seconds after the page | untested |  |  | `slow-app` |

## Billing on another host

| Shape | Today | Collected | Note | Case |
| --- | --- | --- | --- | --- |
| Billing links out to a hosted billing portal | untested |  | Not supported from the supplier's page: access covers one exact site. Start the search on the hosted portal instead. | `hosted-portal` |
| JSON list with PDF addresses on another host | untested |  |  | `json-other-host` |
| PDF links on another host | untested |  |  | `other-host` |
| Links to invoices hosted by Stripe | untested |  |  | `stripe-hosted` |

## Language

| Shape | Today | Collected | Note | Case |
| --- | --- | --- | --- | --- |
| Finnish portal, billing behind the account menu | untested |  |  | `finnish-from-menu` |
| Server-rendered rows with a download button, in Danish | untested |  |  | `language-da` |
| Server-rendered rows with a download button, in German | untested |  |  | `language-de` |
| Server-rendered rows with a download button, in Spanish | untested |  |  | `language-es` |
| Server-rendered rows with a download button, in Finnish | untested |  |  | `language-fi` |
| Server-rendered rows with a download button, in French | untested |  |  | `language-fr` |
| Server-rendered rows with a download button, in Norwegian | untested |  |  | `language-nb` |
| Server-rendered rows with a download button, in Dutch | untested |  |  | `language-nl` |
| Server-rendered rows with a download button, in Swedish | untested |  |  | `language-sv` |
| Swedish portal, search started on the home page | untested |  |  | `swedish-from-home` |

## Must be refused

| Shape | Today | Collected | Note | Case |
| --- | --- | --- | --- | --- |
| Invoices the person issued to their own customers | untested |  |  | `customer-invoices` |
| The same documents in Swedish | untested |  |  | `documents-only-sv` |
| Guide, terms and price list as PDF, no invoice | untested |  |  | `documents-only` |
| An empty JSON list | untested |  |  | `json-no-invoices` |
| The person is not signed in | untested |  |  | `logged-out` |
| An account with no invoices | untested |  |  | `no-invoices` |
| Billing asks for the password again | untested |  |  | `password-again` |
| The session ends after two documents | untested |  |  | `session-expires` |
