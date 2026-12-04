# Closing documents and requirement sources

CDEs send a deal's executed closing documents to Impact Marketplace through the platform. Impact builds the deal's compliance requirements from them and links each requirement to the document it comes from.

## CDE uploads

A CDE reviewer or admin on a deal uploads from the deal's Documents page (CDE portal → Deals → the deal → "Documents · upload closing documents"). The upload form offers closing-document types:

- QLICI loan agreement and QLICI note
- community benefits agreement
- fee, investment fund operating, put/call, disbursing, guaranty and indemnity agreements
- leverage loan documents
- financial forecast, flow of funds, closing checklist and post-closing summary
- other

A CDE picks one of two sharing levels. The server rejects any other:

| Choice | Stored scope | Who sees it |
|---|---|---|
| Impact Marketplace and my CDE | `impact_only` | Impact and the uploading CDE (owners always see their own documents) |
| Everyone on the deal | `deal_shared` | Every organization on the deal with shared-evidence access, including the other CDEs and the QALICB |

The document belongs to the uploader's organization on that deal. A CDE can add versions only to documents its own organization uploaded. Uploads are versioned and malware-scanned like any other evidence. The server also now rejects an unknown share scope from any uploader.

## Linking requirements to documents

In the Requirement Builder, Impact can:

- **New draft:** choose an uploaded source document. Add a page and section if needed. When no name is typed, the source takes the document's title.
- **Existing requirements, including published ones:** link each source citation to an uploaded document, or unlink it (`PATCH /deals/:dealId/requirement-definitions/:id/sources/:sourceId`). This records where a clause lives without changing what the requirement asks for, so it doesn't need a new version. Each link and unlink is audited.

Only a live document on the same deal can be linked.

On the QALICB's task page, the source name links to the deal's documents only when the QALICB can open that document. A document shared only with Impact and the uploading CDE stays a plain name.

## Notifying Impact

When a CDE uploads a document, or a new version of one, every Impact super admin, compliance manager and analyst on the deal is notified in-app and by email (the notification type is `cde_document_uploaded`). The notification names the CDE, the document and its type, and the deal. It's listed in each user's notification preferences as "A CDE uploaded a document", so they can turn either channel off. QALICB and Impact uploads don't trigger it.
