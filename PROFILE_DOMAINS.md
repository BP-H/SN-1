# Public profile addresses

The public profile, posts and media stay on the existing account. The frontend rewrites a creator hostname at /, /@handle and /id/123 to /users/handle. Numeric links and domain connections follow the account through a rename. The existing website link on an avatar remains independent. The read-only federation preview and credentials are outside this feature.

## Connect a hostname

Select **Connect my own domain after signup** or open **Profile links & domain** on your own /users/ page. Use one hostname per account. To retain an existing website, choose a subdomain instead of its main address.

1. Request a TXT record. Publish the full name and value at the authoritative DNS provider. Some providers add the zone suffix automatically.
2. Check the record within 24 hours. Leave it published. Only verified, unique hostnames resolve. During traffic the resolver rechecks DNS after 15 minutes. A missing record or a failed lookup pauses routing. The account owner can disconnect immediately.
3. If automatic provisioning is enabled, select **Activate hosting**. Follow the returned hostname-specific verification and DNS instructions, then recheck. Otherwise ask the project operator to attach the exact verified hostname.
4. Check HTTPS, the profile name and the tabs at the custom address. Sign-in, account changes and deeper links use the main SuperNova origin.

## Hosting and deployment

Deploy the FastAPI service before the Next frontend. Startup creates a separate profile_domains table and binds preapproved hosts once to existing account IDs. The only initial assignment is www.synk.church, already verified on the SN-1 production project. synk.church retains its existing redirect. Re-running startup preserves disconnects and never reassigns an approved host to a recycled username. Remove or replace APPROVED for independent instances.

Manual provisioning works without credentials in the app. Check GET /profile-addresses/resolve?host=HOST against the requested account. Add the exact hostname to the SN-1 production project in Vercel. Use the records returned by that project and complete verification and SSL provisioning. Leave unrelated DNS, mail, existing websites and nameservers alone. The dashboard remains authoritative for manually attached aliases. The profile panel confirms TXT ownership separately.

Optional automated provisioning uses three private backend variables, SN_DOMAIN_PROJECT, SN_DOMAIN_TEAM and SN_DOMAIN_TOKEN. Scope the credential to domain management for the deployment. Keep it out of the client, source, logs and chat. The provider endpoint only acts after a fresh account-bound DNS proof. It never edits DNS or removes aliases. After a disconnect also remove unused custom project aliases in the dashboard after the owner has moved their traffic. Do not release a hostname still pointing at the project without coordinating DNS.

For new official SuperNova aliases, keep the frontend siteHost list and backend reserved names aligned. Creator hosts receive the public view only. For non-default CORS deployments, make sure public reads are permitted from the new origin.

## Checks

Run the following in the backend and frontend directories respectively.

```sh
python -m pytest -q tests/test_profile_domains.py
```

```sh
node --test tests/profile-addresses.test.mjs
npm run lint
npm run build
```

Confirm the original /users/ URL, the two short addresses, the custom homepage and a profile tab. Unknown unconnected hosts should return 404. During rollback revert the frontend first. Leave the additive table in place for reconnects.
