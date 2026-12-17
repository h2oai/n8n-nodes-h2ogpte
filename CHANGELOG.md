# Changelog

## 0.1.3

### Fixed

25 operations sent a placeholder such as `{username}` to h2oGPTe in place of the value you entered. They now send the value:

- **Chat:** Gets Stats of a Agent Server Directory
- **Collection:** Import an Already Stored Document to an Existing Collection, Removes Sharing of a Collection to a User, Removes the Document From the Collection, Returns Specific Chunks in a Collection, Shares a Collection to a Group, Shares a Collection to a User
- **Configuration:** Deletes Role Configuration Items, Deletes User Configuration Items, Resets User Configuration Item, Sets Configuration Item for a Given Role, Sets User Configuration Item
- **Document:** Removes a Tag From a Document
- **Model:** Runs a Self-Test for a Given Model
- **Permission:** Assigns Permission to a Given Role, Assigns Roles to a Given Group, Assigns Roles to a Given User, Associates a User with a Document They Have Permission On, Removes Permission From a Given Role, Removes Roles From a Given Group, Removes Roles From a Given User
- **Prompt Template:** Removes Access to a Prompt Template for a Group, Removes Sharing of a Prompt Template to a User, Shares a Prompt Template to a User, Shares a Prompt Template with a Group

### Changed

- **Requires n8n 1.85 or later.** On older versions the node doesn't load, so stay on 0.1.2 there.
- The node can now be used as a tool by n8n's AI Agent. This makes all its operations available to an agent, including the ones that delete data.

### Notes

- n8n 3.x blocks installing this package by default, because it isn't verified by n8n. To install it, set `N8N_UNVERIFIED_PACKAGES_ENABLED=true`.
