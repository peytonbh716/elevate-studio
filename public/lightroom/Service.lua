-- Elevate in Lightroom Classic: under File, Export, and as a Publish Service.
local LrBinding = import 'LrBinding'
local LrDialogs = import 'LrDialogs'
local LrErrors = import 'LrErrors'
local LrFileUtils = import 'LrFileUtils'
local LrHttp = import 'LrHttp'
local LrPathUtils = import 'LrPathUtils'
local LrTasks = import 'LrTasks'
local LrView = import 'LrView'

local Api = require 'Api'
local Sizes = require 'Sizes'
local bind = LrView.bind

local NEW = 'new'

local service = {
	supportsIncrementalPublish = true,
	small_icon = 'icon.png',
	hideSections = { 'exportLocation', 'video' },
	allowFileFormats = { 'JPEG' },
	allowColorSpaces = { 'sRGB' },
	hidePrintResolution = true,
	canExportVideo = false,
	exportPresetFields = {
		{ key = 'elvGallery', default = '' },
		{ key = 'elvProject', default = '' },
		{ key = 'elvName', default = '' },
		{ key = 'elvSection', default = '' },
		{ key = 'elvSmall', default = false },
	},
	titleForPublishedCollection = 'Gallery',
	titleForPublishedCollection_standalone = 'Gallery',
	titleForPublishedSmartCollection = 'Smart gallery',
	titleForGoToPublishedCollection = 'Open Elevate',
	titleForGoToPublishedPhoto = 'disable',
}

---------------------------------------------------------------- choosing where photos go

-- Fills "lists" with the studio's galleries and projects. "picked" is the table that holds the choice.
-- had: a published gallery that is already in Elevate, being edited.
local function load( lists, picked, had )
	lists.elvStatus = 'Connecting to Elevate…'
	lists.elvReady = false
	LrTasks.startAsyncTask( function()
		local got, why = Api.get( '/api/lr/start' )
		if not got then lists.elvStatus = why return end
		local gals, projs, seen = {}, {}, {}
		local remote = had and had:getRemoteId()
		if remote then remote = tostring( remote ) else gals[ 1 ] = { title = 'Make a new gallery', value = NEW } end
		for _, g in ipairs( got.galleries ) do
			gals[ #gals + 1 ] = { title = g.name == g.client and g.name or ( g.name .. ' (' .. g.client .. ')' ), value = g.id }
			seen[ g.id ] = true
		end
		for _, p in ipairs( got.projects ) do
			projs[ #projs + 1 ] = { title = p.date ~= '' and ( p.name .. ', ' .. p.date ) or p.name, value = p.id }
			seen[ p.id ] = true
		end
		if not seen[ picked.elvGallery ] then picked.elvGallery = remote and ( seen[ remote ] and remote or ( gals[ 1 ] and gals[ 1 ].value or '' ) ) or NEW end
		if not seen[ picked.elvProject ] then picked.elvProject = projs[ 1 ] and projs[ 1 ].value or '' end
		picked.elvSmall = got.small and true or false
		lists.elvGalleries, lists.elvProjects = gals, projs
		lists.elvStatus = 'Connected to ' .. got.studio .. ( #projs == 0 and '. Add a client in Elevate first.' or '' )
		lists.elvReady = true
	end )
end

local function chooser( f, lists, picked, naming )
	local isNew = bind { key = 'elvGallery', bind_to_object = picked, transform = function( v ) return v == NEW end }
	local label = LrView.share 'elv_label'
	local rows = {
		spacing = f:control_spacing(),
		f:static_text { title = bind { key = 'elvStatus', bind_to_object = lists }, fill_horizontal = 1, width_in_chars = 48 },
		f:row {
			f:static_text { title = 'Gallery', alignment = 'right', width = label },
			f:popup_menu { items = bind { key = 'elvGalleries', bind_to_object = lists }, value = bind { key = 'elvGallery', bind_to_object = picked }, enabled = bind { key = 'elvReady', bind_to_object = lists }, width_in_chars = 34 },
		},
		f:row {
			f:static_text { title = 'Client', alignment = 'right', width = label },
			f:popup_menu { items = bind { key = 'elvProjects', bind_to_object = lists }, value = bind { key = 'elvProject', bind_to_object = picked }, enabled = isNew, width_in_chars = 34 },
		},
	}
	if naming then
		rows[ #rows + 1 ] = f:row {
			f:static_text { title = 'New gallery name', alignment = 'right', width = label },
			f:edit_field { value = bind { key = 'elvName', bind_to_object = picked }, placeholder_string = "The client's name", immediate = true, enabled = isNew, width_in_chars = 34 },
		}
	end
	rows[ #rows + 1 ] = f:row {
		f:static_text { title = 'Section (optional)', alignment = 'right', width = label },
		f:edit_field { value = bind { key = 'elvSection', bind_to_object = picked }, placeholder_string = 'Ceremony, Reception…', immediate = true, width_in_chars = 34 },
	}
	return f:column( rows )
end

function service.startDialog( props )
	props.LR_format = 'JPEG'
	props.LR_export_colorSpace = 'sRGB'
end

function service.sectionsForTopOfDialog( f, props )
	-- The lists sit beside the settings while the window is open. Only the keys in exportPresetFields are ever saved.
	props.elvGalleries, props.elvProjects = {}, {}
	load( props, props )
	if props.LR_isExportForPublish or props.LR_editingExistingPublishConnection or props.LR_publish_connectionName then
		return { { title = 'Elevate',
			f:static_text { title = bind { key = 'elvStatus', bind_to_object = props }, fill_horizontal = 1, width_in_chars = 48 },
			f:static_text { title = 'After saving, right-click Elevate under Publish Services and choose Create Gallery.', fill_horizontal = 1 },
		} }
	end
	return { { title = 'Elevate gallery', chooser( f, props, props, true ) } }
end

function service.updateExportSettings( s )
	s.LR_format = 'JPEG'
	s.LR_export_colorSpace = 'sRGB'
	-- With only the space that comes with Elevate, photos are kept at one screen size.
	if s.elvSmall then
		s.LR_size_doConstrain = true
		s.LR_size_resizeType = 'longEdge'
		s.LR_size_maxWidth = 2048
		s.LR_size_maxHeight = 2048
		s.LR_size_units = 'pixels'
		s.LR_size_doNotEnlarge = true
	end
end

---------------------------------------------------------------- the publish service

function service.getCollectionBehaviorInfo()
	return { defaultCollectionName = 'My first gallery', defaultCollectionCanBeDeleted = true, canAddCollection = true, maxCollectionSetDepth = 5 }
end

function service.viewForCollectionSettings( f, settings, info )
	local c = info.collectionSettings
	for _, k in ipairs { 'elvGallery', 'elvProject', 'elvSection' } do if c[ k ] == nil then c[ k ] = '' end end
	local l = LrBinding.makePropertyTable( info.pluginContext )
	l.elvGalleries, l.elvProjects = {}, {}
	load( l, c, info.publishedCollection )
	return f:group_box { title = 'Elevate', fill_horizontal = 1, chooser( f, l, c, false ) }
end

-- Only a new edit sends a photo again. A star or a keyword does not.
function service.metadataThatTriggersRepublish()
	return { default = false }
end

-- Taking a photo out of a gallery in Lightroom takes it off the client's gallery at the next Publish.
function service.deletePhotosFromPublishedCollection( settings, ids, deleted )
	for _, id in ipairs( ids ) do
		local g, item = tostring( id ):match( '^(%w+)/(%w+)$' )
		if g then
			local got, why, status = Api.remove( '/api/lr/g/' .. g .. '/photos/' .. item )
			if not got and status ~= 404 then LrErrors.throwUserError( why ) end
		end
		deleted( id )
	end
end

-- Tidying up in Lightroom never empties a client's gallery. That is done in Elevate.
function service.shouldDeletePhotosFromServiceOnDeleteFromCatalog() return 'ignore' end
function service.shouldDeletePublishedCollection()
	local go = LrDialogs.confirm( 'Remove this from Lightroom?', 'The gallery and its photos stay in Elevate. To delete a gallery, open Galleries in Elevate.', 'Remove from Lightroom', 'Cancel' )
	return go == 'ok' and 'ignore' or 'cancel'
end
function service.shouldDeletePublishService()
	local go = LrDialogs.confirm( 'Remove Elevate from Lightroom?', 'Your galleries stay in Elevate.', 'Remove', 'Cancel' )
	return go == 'ok' and 'delete' or 'cancel'
end
function service.deletePublishedCollection() end
function service.renamePublishedCollection() end
function service.reparentPublishedCollection() end
function service.goToPublishedCollection() LrHttp.openUrlInBrowser( Api.url .. '/app#delivery' ) end

---------------------------------------------------------------- sending photos

-- Finds or makes the gallery and section. Gives { id, name, section } or nil and why.
local function target( want, name )
	local id = want.elvGallery
	if not id or id == '' or id == NEW then
		if not want.elvProject or want.elvProject == '' then return nil, 'Choose a gallery or a client first.' end
		local made, why = Api.post( '/api/lr/galleries', { projectId = want.elvProject, name = name } )
		if not made then return nil, why end
		id = made.id
	end
	local g, why, status = Api.get( '/api/lr/g/' .. id )
	if not g then return nil, status == 404 and 'That gallery is no longer in Elevate. Choose another one.' or why end
	local section = ''
	if want.elvSection and want.elvSection:match( '%S' ) then
		local s, no = Api.post( '/api/lr/g/' .. id .. '/section', { name = want.elvSection } )
		if not s then return nil, no end
		section = s.id
	end
	return { id = id, name = g.name, section = section, live = g.live }
end

-- One finished photo. Gives its id and whether Elevate still has to finish it, or nil and why.
local function send( g, path, photo )
	local bytes = Sizes.read( path )
	if not bytes then return nil, 'The photo could not be read.' end
	local w, h = Sizes.of( bytes )
	if w < 1 or h < 1 then return nil, 'Lightroom did not make a JPEG for this photo.' end
	local got, why = Api.post( '/api/lr/g/' .. g.id .. '/photos', { src = photo:getRawMetadata( 'uuid' ), name = LrPathUtils.leafName( path ), sec = g.section } )
	if not got then return nil, why end
	local at, small = '/api/lr/g/' .. g.id .. '/photos/' .. got.id, Sizes.make( path, w, h )
	local pageCrc, need = 0, not small
	if small and got.small and not got.marked then
		-- With only the space that comes with Elevate, this one copy is the whole photo.
		local a, no = Api.send( at .. '/t', small.thumb, 0 )
		if a then a, no = Api.send( at .. '/m', bytes, small.crc ) end
		if not a then return nil, no end
		local done, bad = Api.post( at .. '/done', { w = w, h = h, size = a.size, crc = a.crc, crcM = a.crc, need = false } )
		if not done then return nil, bad end
		return g.id .. '/' .. got.id, done.waits
	end
	if small then
		local a, no = Api.send( at .. '/t', small.thumb, 0 )
		if not a then return nil, no end
		-- A gallery with a watermark gets its page copy from Elevate, with the mark on it. This copy never goes up without one.
		if got.marked then
			need = true
		else
			a, no = Api.send( at .. '/m', small.page, small.pageCrc )
			if not a then return nil, no end
			pageCrc = a.crc
		end
	end
	local o, no = Api.send( at .. '/o', bytes, small and small.crc )
	if not o then return nil, no end
	local done, bad = Api.post( at .. '/done', { w = w, h = h, size = o.size, crc = o.crc, crcM = pageCrc, need = need } )
	if not done then return nil, bad end
	return g.id .. '/' .. got.id, done.waits
end

function service.processRenderedPhotos( functionContext, exportContext )
	local session, props = exportContext.exportSession, exportContext.propertyTable
	local total, published = session:countRenditions(), exportContext.publishedCollection
	local want, name = props, props.elvName
	if published then
		want = published:getCollectionInfoSummary().collectionSettings or {}
		name = exportContext.publishedCollectionInfo.name
		local remote = exportContext.publishedCollectionInfo.remoteId
		if remote and tostring( remote ) ~= '' then
			-- This gallery was made or chosen at an earlier Publish, unless another one has been picked since.
			if not want.elvGallery or want.elvGallery == '' or want.elvGallery == NEW then want = { elvGallery = tostring( remote ), elvSection = want.elvSection } end
		end
	end
	if not name or not name:match( '%S' ) then name = 'Gallery' end

	local progress = exportContext:configureProgress { title = total == 1 and 'Sending 1 photo to Elevate' or ( 'Sending ' .. total .. ' photos to Elevate' ) }
	local g, why = target( want, name )
	if not g then
		if published then why = why .. ' Right-click the gallery under Publish Services and choose Edit Gallery.' end
		LrErrors.throwUserError( 'Nothing was sent. ' .. why )
	end
	if published then
		session:recordRemoteCollectionId( g.id )
		session:recordRemoteCollectionUrl( Api.url .. '/app#delivery' )
	end

	local sent, waits, failed, first = 0, 0, 0, nil
	for _, rendition in exportContext:renditions { stopIfCanceled = true } do
		local ok, path = rendition:waitForRender()
		if progress:isCanceled() then break end
		local id, more
		if ok then id, more = send( g, path, rendition.photo ) else more = tostring( path ) end
		if id then
			sent = sent + 1
			if more then waits = waits + 1 end
			if published then rendition:recordPublishedPhotoId( id ) end
		else
			failed = failed + 1
			first = first or more
			rendition:uploadFailed( more or 'That photo could not be sent.' )
		end
		if ok and LrFileUtils.exists( path ) then LrFileUtils.delete( path ) end
	end

	if sent == 0 and failed == 0 then return end
	local count = function( n ) return n == 1 and '1 photo' or ( n .. ' photos' ) end
	local lines = {}
	if failed > 0 then lines[ #lines + 1 ] = count( failed ) .. ' did not send: ' .. tostring( first ) end
	if waits > 0 then lines[ #lines + 1 ] = 'Open the gallery in Elevate once so it can finish ' .. count( waits ) .. '.' end
	if not g.live then lines[ #lines + 1 ] = 'Your client cannot see the gallery until you turn it on in Elevate.' end
	-- Publishing again to a gallery that is already on needs no window.
	if published and failed == 0 and waits == 0 and g.live then return end
	if LrDialogs.confirm( count( sent ) .. ' added to ' .. g.name, table.concat( lines, '\n\n' ), 'Open Elevate', 'Close' ) == 'ok' then LrHttp.openUrlInBrowser( Api.url .. '/app#delivery' ) end
end

return service
